import {PDF,P12Signer} from '@libpdf/core';
import * as p from 'pkijs';
import {Integer,Utf8String,BitString,OctetString} from 'asn1js';
const sha='SHA-256';
async function generate(name,pass){
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:3072,publicExponent:new Uint8Array([1,0,1]),hash:sha},true,['sign','verify']);
 const c=new p.Certificate();
 c.version=2;
 const serial=crypto.getRandomValues(new Uint8Array(16));serial[0]=(serial[0]&127)||1;
 c.serialNumber=new Integer({valueHex:serial.buffer});
 for(const dn of [c.subject,c.issuer])dn.typesAndValues.push(new p.AttributeTypeAndValue({type:'2.5.4.3',value:new Utf8String({value:name})}));
 c.notBefore.value=new Date(Date.now()-300000);
 const end=new Date();end.setUTCFullYear(end.getUTCFullYear()+2);c.notAfter.value=end;
 await c.subjectPublicKeyInfo.importKey(pair.publicKey);
 c.extensions=[new p.Extension({extnID:'2.5.29.19',critical:true,extnValue:new p.BasicConstraints({cA:false}).toSchema().toBER(false)}),new p.Extension({extnID:'2.5.29.15',critical:true,extnValue:new BitString({unusedBits:6,valueHex:new Uint8Array([192]).buffer}).toBER(false)})];
 await c.sign(pair.privateKey,sha);
 const password=new TextEncoder().encode(pass).buffer;
 const pk=await crypto.subtle.exportKey('pkcs8',pair.privateKey);
 const keyBag=new p.PKCS8ShroudedKeyBag({parsedValue:p.PrivateKeyInfo.fromBER(pk)});
 await keyBag.makeInternalValues({password,contentEncryptionAlgorithm:{name:'AES-CBC',length:256},hmacHashAlgorithm:sha,iterationCount:600000});
 new Uint8Array(pk).fill(0);
 const bagAttributes=[new p.Attribute({type:'1.2.840.113549.1.9.21',values:[new OctetString({valueHex:serial.buffer})]})];
 const safeBags=[new p.SafeBag({bagId:'1.2.840.113549.1.12.10.1.3',bagValue:new p.CertBag({parsedValue:c}),bagAttributes}),new p.SafeBag({bagId:'1.2.840.113549.1.12.10.1.2',bagValue:keyBag,bagAttributes})];
 const authenticatedSafe=new p.AuthenticatedSafe({parsedValue:{safeContents:[{privacyMode:0,value:new p.SafeContents({safeBags})}]}});
 await authenticatedSafe.makeInternalValues({safeContents:[{}]});
 const pfx=new p.PFX({parsedValue:{integrityMode:0,authenticatedSafe}});
 await pfx.makeInternalValues({password,iterations:100000,pbkdf2HashAlgorithm:sha,hmacHashAlgorithm:sha});
 return new Uint8Array(pfx.toSchema().toBER(false));
}
async function unlock(bytes,pass){
 let signer;
 try{signer=await P12Signer.create(bytes,pass,{buildChain:false})}
 catch{throw Error('Cannot unlock this ID. Check the password and use a P12 or PFX containing a certificate and private key.')}
 const certs=[signer.certificate,...signer.certificateChain];
 const challenge=crypto.getRandomValues(new Uint8Array(32)),proof=await signer.sign(challenge,sha);
 for(const raw of certs){
  const c=p.Certificate.fromBER(raw);
  const isEC=signer.signatureAlgorithm==='ECDSA';
  let pub;
  try{
   pub=isEC?await c.getPublicKey():await crypto.subtle.importKey('spki',c.subjectPublicKeyInfo.toSchema().toBER(false),{name:'RSASSA-PKCS1-v1_5',hash:sha},false,['verify']);
   const sig=isEC?p.createECDSASignatureFromCMS((await import('asn1js')).fromBER(proof).result,Math.ceil(Number(pub.algorithm.namedCurve.slice(2))/8)):proof;
   if(!await crypto.subtle.verify(isEC?{name:'ECDSA',hash:sha}:pub.algorithm.name,pub,sig,challenge))continue;
  }catch{continue}
  if(pub.algorithm.modulusLength<2048)throw Error('Use an RSA key of at least 2048 bits.');
  if(new Date()<c.notBefore.value||new Date()>c.notAfter.value)throw Error('This certificate is expired or not yet valid.');
  const usage=c.extensions?.find(x=>x.extnID==='2.5.29.15')?.parsedValue;
  if(usage&&!(usage.valueBlock.valueHexView[0]&192))throw Error('This certificate does not permit signing.');
  if(c.extensions?.some(x=>x.extnID==='2.5.29.19'&&x.parsedValue?.cA))throw Error('Use a personal signing ID, not a certificate authority key.');
  signer.certificate=raw;signer.certificateChain=certs.filter(x=>x!==raw);
  const label=dn=>String((dn.typesAndValues.find(x=>x.type==='2.5.4.3')||dn.typesAndValues[0])?.value.valueBlock.value||'Unnamed').replace(/[\u202A-\u202E\u2066-\u2069]/g,'');
  const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest(sha,raw)),b=>b.toString(16).padStart(2,'0')).join(':');
  return {signer,name:label(c.subject),issuer:label(c.issuer),expires:c.notAfter.value.toLocaleDateString(),fingerprint,self:c.subject.isEqual(c.issuer)};
 }
 throw Error('No supported certificate matches the private key. Try an RSA or P-256 signing ID.');
}
async function sign(bytes,signer,reason){
 const pdf=await PDF.load(bytes);
 if(pdf.getForm()?.getSignatureFields().some(f=>f.isSigned()))throw Error('This file already contains a signature. Start with an unsigned original.');
 const result=await pdf.sign({signer,digestAlgorithm:sha,subFilter:'adbe.pkcs7.detached',reason:reason||undefined,estimatedSize:32768,fieldName:'HaintPDF_'+crypto.randomUUID().replaceAll('-','')});
 return result.bytes;
}
window.signKit={generate,unlock,sign};
