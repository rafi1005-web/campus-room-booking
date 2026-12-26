export default { esbuild: { jsx: 'automatic' }, server: { proxy: { '/api': 'http://gateway:3000' } } };
