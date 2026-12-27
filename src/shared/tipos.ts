export type Urgencia = 'urgente' | 'normal' | 'sem_pressa';

export interface Opcao {
  id: string;
  /** null: loja física */
  url: string | null;
  loja: string;
  nome: string | null;
  /** Imagem lida da loja online. */
  imagem: string | null;
  /** Ids das fotos da pessoa; falta em dados guardados no aparelho antes desta versão. */
  fotos?: string[];
  precoCentavos: number | null;
  precoVistoEm: number | null;
  observacao: string;
  favorita: boolean;
  criadoPor: string;
  criadoEm: number;
}

export interface Produto {
  id: string;
  nome: string;
  urgencia: Urgencia;
  /** AAAA-MM-DD */
  dataLimite: string | null;
  criadoPor: string;
  criadoEm: number;
  compradoEm: number | null;
  opcoes: Opcao[];
}

export interface ItemMercado {
  id: string;
  nome: string;
  quantidade: string;
  riscado: boolean;
  criadoEm: number;
}

export interface Estado {
  produtos: Produto[];
  mercado: ItemMercado[];
  /** Nomes já comprados, dos mais comprados para os menos. */
  sugestoes: string[];
  /** Quantos, do começo de `sugestoes`, já foram comprados alguma vez. */
  comprados: number;
  /** Muda quando uma compra entra, sai ou é corrigida; falta em dados guardados antes desta versão. */
  versaoCompras?: string;
}

export type OpMercado = { opId: string } & (
  | { tipo: 'adicionar'; id: string; nome: string; quantidade: string; criadoEm: number }
  | { tipo: 'riscar'; id: string; riscado: boolean }
  | { tipo: 'remover'; id: string }
  | { tipo: 'finalizar'; ids: string[] }
  /** Desfaz um remover ou, com `compra`, um finalizar. */
  | { tipo: 'restaurar'; itens: ItemMercado[]; compra: boolean }
);

export interface DadosProduto {
  nome: string;
  urgencia: Urgencia;
  dataLimite: string | null;
}

export interface DadosOpcao {
  nome: string | null;
  imagem: string | null;
  precoCentavos: number | null;
  observacao: string;
}

export const LOJA_FISICA = 'Loja física';
export const MAX_FOTOS = 8;
export const DIAS_COMPRADO = 3;
export const DIA_MS = 86_400_000;

export interface ItemCompra {
  /** Como veio impresso no cupom; vazio no item digitado à mão. */
  descricao: string;
  nome: string;
  /** "500 g", "12 un"; vazio quando o cupom não diz ou o item é pesado. */
  tamanho: string;
  medida: 'un' | 'kg';
  quantidade: number;
  totalCentavos: number;
}

export interface DadosCompra {
  mercado: string;
  cnpj: string;
  chave: string | null;
  /** AAAA-MM-DD */
  data: string;
  totalCentavos: number;
  itens: ItemCompra[];
}

export interface Compra extends DadosCompra {
  id: string;
  criadoPor: string;
}

/** O que a IA leu, para a pessoa conferir antes de salvar. */
export interface CupomLido {
  mercado: string;
  cnpj: string;
  data: string;
  totalCentavos: number;
  itens: (ItemCompra & { conferir: boolean })[];
  avisos: string[];
}

export const MAX_PARTES_CUPOM = 8;
export const MAX_ITENS_COMPRA = 300;
