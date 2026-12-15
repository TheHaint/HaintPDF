<?php
/**
 * Plugin Name: KO4SMX HaintPDF
 * Description: Serves the browser-based HaintPDF editor on the HaintPDF page only.
 * Version: 1.2.0
 */
defined( 'ABSPATH' ) || exit;

add_action( 'template_redirect', static function () {
    if ( ! is_page( 200 ) || is_feed() || is_embed() || is_trackback() || post_password_required() ) {
        return;
    }
    $page = get_queried_object();
    if ( 'haintpdf' !== $page->post_name || 'publish' !== $page->post_status ) {
        return;
    }
    $html = file_get_contents( __DIR__ . '/editor.html' );
    if ( false === $html ) {
        return;
    }
    $assets = esc_url( plugins_url( 'assets/', __FILE__ ) );
    header( 'Content-Type: text/html; charset=UTF-8' );
    header( "Content-Security-Policy: frame-ancestors 'self'" );
    echo str_replace( './assets/', $assets, $html );
    exit;
}, 0 );
