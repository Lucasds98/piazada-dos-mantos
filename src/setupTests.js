// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';

// O React Router 7 usa TextEncoder, ausente no jsdom do Jest do CRA
import { TextDecoder, TextEncoder } from 'util';

Object.assign(global, { TextDecoder, TextEncoder });

// Catálogo compartilhado da loja (src/api/storeProducts.js): cada teste começa
// sem cache. O require fica dentro do beforeEach para usar a mesma instância
// do módulo que o teste carregou (com os mocks de ../api/products)
beforeEach(() => {
  require('./api/storeProducts').resetStoreProductsCache();
});
