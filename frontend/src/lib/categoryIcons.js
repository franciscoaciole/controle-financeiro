import { createElement } from 'react';
import {
  ShoppingCart,
  Car,
  Home,
  Utensils,
  HeartPulse,
  Tv,
  Wallet,
  Smile,
  PawPrint,
  Repeat,
} from 'lucide-react';

const icons = {
  Salário: Wallet,
  Pix: Wallet,
  Alimentação: Utensils,
  Transporte: Car,
  Moradia: Home,
  Saúde: HeartPulse,
  Assinaturas: Repeat,
  Entretenimento: Tv, // contas antigas ainda podem ter
  Lazer: Smile,
  Pets: PawPrint,
};

export function getCategoryIcon(name) {
  return icons[name] || ShoppingCart;
}

// Renderiza o ícone da categoria sem criar componente durante o render
export function CategoryIcon({ name, ...props }) {
  return createElement(getCategoryIcon(name), props);
}
