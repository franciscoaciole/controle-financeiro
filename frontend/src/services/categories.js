import api from './api';
import { contracts, checkInput, checkResponse } from './contracts';
import { storedCategoryName } from '../lib/categoryNames';

// A tela mostra as categorias padrão traduzidas; a conta guarda o nome em português
const stored = (payload) => (payload?.name ? { ...payload, name: storedCategoryName(payload.name) } : payload);

const { input, response } = contracts;

export async function getCategories() {
  const { data } = await api.get('/categories');
  return checkResponse(response.categoryList, data, 'categorias');
}

export async function createCategory(payload) {
  checkInput(input.categoryCreate, payload);
  const { data } = await api.post('/categories', stored(payload));
  return checkResponse(response.category, data, 'categoria criada');
}

export async function updateCategory(id, payload) {
  checkInput(input.categoryUpdate, payload);
  const { data } = await api.put(`/categories/${id}`, stored(payload));
  return checkResponse(response.category, data, 'categoria editada');
}

export async function deleteCategory(id) {
  await api.delete(`/categories/${id}`);
}
