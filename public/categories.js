export const initialCategories = [
  { id:'bem-estar', title:'Bem-estar', text:'Cuidados com a saúde física e mental, hábitos que equilibram a rotina e mais qualidade de vida.', icon:'lotus' },
  { id:'carreira', title:'Carreira', text:'Gestão da carreira, propósito profissional, transições e caminhos para crescer com significado.', icon:'briefcase' },
  { id:'produtividade', title:'Produtividade', text:'Estratégias, ferramentas e hábitos para fazer mais do que importa, com leveza e foco.', icon:'check' },
  { id:'desenvolvimento-pessoal', title:'Desenvolvimento Pessoal', text:'Autoconhecimento, inteligência emocional, mentalidade e reflexões para evoluir continuamente.', icon:'sprout' },
  { id:'tecnologia-e-rotina', title:'Tecnologia & Rotina', text:'Como usar a tecnologia a seu favor, organizar a rotina e manter o equilíbrio no dia a dia.', icon:'laptop' },
  { id:'estilo-de-vida', title:'Estilo de Vida', text:'Inspirações, viagens, cultura, bem-viver e escolhas que tornam a rotina mais rica e prazerosa.', icon:'heart' }
];

export const categories = [...initialCategories];
export function setCategories(items) {
  categories.splice(0, categories.length, ...items);
}
export const categoryName = id => categories.find(category => category.id === id)?.title ?? id;
