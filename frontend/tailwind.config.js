/** @type {import('tailwindcss').Config} */
// Result Sheet tokens: a pale ledger desk, ink text, deep pine for
// actions, and one yellow marker used only as fill/underline/halo.
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,jsx,ts,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                desk: '#EDEFEA',
                sheet: '#FFFFFF',
                paper: '#F7F8F5',
                ink: '#17211B',
                pine: '#175E4C',
                pineldeep: '#114636',
                marker: '#F2C230',
                fade: '#57665E',
                line: '#D9DFDA',
                danger: '#B42318',
                li: '#2456A6',
                libg: '#E8EEF8',
            },
            fontFamily: {
                sans: ['system-ui', '-apple-system', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
            },
            animation: {
                'fade-in': 'fadeIn 0.3s ease-in',
            },
            keyframes: {
                fadeIn: {
                    '0%': { opacity: '0' },
                    '100%': { opacity: '1' },
                },
            },
        },
    },
    plugins: [],
};
