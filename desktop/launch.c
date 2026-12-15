#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shellapi.h>
static WCHAR path[32768];
int WINAPI WinMain(HINSTANCE a,HINSTANCE b,LPSTR args,int show){
 DWORD n=GetModuleFileNameW(NULL,path,32768);
 if(n && n<32768){
  while(n && path[n-1]!=L'\\') --n;
  if(n && n+16<32768){
   lstrcpyW(path+n,L"HaintPDF.html");
   if(GetFileAttributesW(path)!=INVALID_FILE_ATTRIBUTES && (INT_PTR)ShellExecuteW(NULL,L"open",path,NULL,NULL,SW_SHOWNORMAL)>32) return 0;
  }
 }
 MessageBoxW(NULL,L"Extract the entire ZIP first, then open HaintPDF.html in your browser.",L"HaintPDF",MB_ICONERROR);
 return 1;
}
#else
#include <mach-o/dyld.h>
#include <unistd.h>
#include <string.h>
int main(void) {
 char path[4096]; uint32_t n=sizeof(path);
 if(_NSGetExecutablePath(path,&n))return 1;
 char *s=strrchr(path,'/');
 if(!s)return 1;
 *s=0;
 if(strlcat(path,"/../Resources/HaintPDF.html",sizeof(path))>=sizeof(path))return 1;
 execl("/usr/bin/open","open",path,(char *)0);
 return 1;
}
#endif
