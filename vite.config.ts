import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url))
        }
    },
    build: {
        license: { fileName: 'licenses.md' }
    },
    plugins: [
        {
            // Vite only inserts the hashed path (/assets/…), but og:image has to be an absolute URL
            name: 'absolute-og-image',
            transformIndexHtml: {
                order: 'post',
                handler: html => html.replace('property="og:image" content="', '$&https://paa.gruppe-adler.de')
            }
        },
        VitePWA({
            strategies: 'injectManifest',
            srcDir: 'src',
            // Emitted as /service-worker.js. Must not change, otherwise returning visitors are stuck on their cached version.
            filename: 'service-worker.ts',
            injectRegister: false, // registered in src/index.ts
            includeManifestIcons: false, // already covered by globPatterns
            injectManifest: {
                globPatterns: ['**/*.{js,css,html,txt,wasm,woff2,png,svg,ico}']
            },
            manifest: {
                name: 'PAA Converter - Gruppe Adler',
                short_name: 'GRAD PAA',
                description:
                    "Online converter for Arma 3's PAA format. Can be used to convert a single or multiple files in bulk and supports paa to png, png to paa, jpg to paa and more.",
                theme_color: '#000000',
                background_color: '#000000',
                display: 'standalone',
                orientation: 'portrait',
                start_url: '.',
                icons: [
                    { src: 'icons/android-chrome-192.png', sizes: '192x192', type: 'image/png' },
                    { src: 'icons/android-chrome-512.png', sizes: '512x512', type: 'image/png' },
                    {
                        src: 'icons/android-chrome-maskable-192.png',
                        sizes: '192x192',
                        type: 'image/png',
                        purpose: 'maskable'
                    },
                    {
                        src: 'icons/android-chrome-maskable-512.png',
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'maskable'
                    }
                ]
            }
        })
    ]
});
