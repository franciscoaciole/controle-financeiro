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
  GraduationCap,
  Plane,
  Shirt,
  Sparkles,
  Gift,
  Baby,
  ReceiptText,
  CreditCard,
  HandHeart,
  Briefcase,
  Store,
  TrendingUp,
  HandCoins,
  Building2,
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
  // Nomes prontos da tela de nova categoria
  Mercado: ShoppingCart,
  Educação: GraduationCap,
  Viagem: Plane,
  Vestuário: Shirt,
  Beleza: Sparkles,
  Presentes: Gift,
  Presente: Gift,
  Filhos: Baby,
  Contas: ReceiptText,
  'Cartão de crédito': CreditCard,
  Doações: HandHeart,
  Freelance: Briefcase,
  Freelas: Briefcase,
  Freela: Briefcase,
  Vendas: Store,
  Investimentos: TrendingUp,
  Reembolso: HandCoins,
  'Aluguel recebido': Building2,
  // Nomes da demonstração em inglês e espanhol (os dados de exemplo saem no idioma do app)
  Salary: Wallet,
  Salario: Wallet,
  Food: Utensils,
  Comida: Utensils,
  Transportation: Car,
  Housing: Home,
  Vivienda: Home,
  Health: HeartPulse,
  Salud: HeartPulse,
  Subscriptions: Repeat,
  Suscripciones: Repeat,
  Leisure: Smile,
  Ocio: Smile,
  Groceries: ShoppingCart,
  Supermercado: ShoppingCart,
  Trip: Plane,
  Viaje: Plane,
};

// Nome sem ícone próprio: receita ganha moedas, despesa ganha o carrinho
export function getCategoryIcon(name, type) {
  return icons[name] || (type === 'INCOME' ? HandCoins : ShoppingCart);
}

// Renderiza o ícone da categoria sem criar componente durante o render
export function CategoryIcon({ name, type, ...props }) {
  return createElement(getCategoryIcon(name, type), props);
}
