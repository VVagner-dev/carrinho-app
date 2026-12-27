import type { ReactNode } from 'react';

export function Logo({ tamanho = 48 }: { tamanho?: number }) {
  const pequeno = tamanho < 40;
  const t = pequeno ? 10 : 7.5;
  return (
    <span className="logo" style={{ width: tamanho, height: tamanho, borderRadius: tamanho * 0.24 }} aria-hidden="true">
      <svg viewBox="0 0 120 120" width="76%" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8 20H20Q24 20 25 24L38 83Q39 87 43 87H98M27 33H112L101 69H35" strokeWidth={t} />
        <path d={pequeno ? 'M70 34V68' : 'M48 34 52 68M69 34 70 68M91 34 87 68M31 51H106'} strokeWidth={pequeno ? 7 : 3.6} />
        <circle cx="49" cy="103" r={pequeno ? 5 : 4} strokeWidth="7" />
        <circle cx="90" cy="103" r={pequeno ? 5 : 4} strokeWidth="7" />
      </svg>
    </span>
  );
}

/* O carrinho é descrito em 3D (comprimento, profundidade, altura) e projetado na tela. */
type Ponto = [x: number, y: number, z: number];
const GIRO = 0.4;
const INCLINACAO = 0.15;

const naTela = ([x, y, z]: Ponto) => {
  const fundo = y * Math.cos(GIRO) - x * Math.sin(GIRO);
  const sx = 34 + x * Math.cos(GIRO) + y * Math.sin(GIRO);
  const sy = 225 - z * Math.cos(INCLINACAO) - fundo * Math.sin(INCLINACAO);
  return [+sx.toFixed(1), +sy.toFixed(1)] as const;
};
const linha = (...pontos: Ponto[]) => `M${pontos.map((p) => naTela(p).join(' ')).join('L')}`;
const entre = (a: Ponto, b: Ponto, t: number): Ponto => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const [A, B, C, D]: [Ponto, Ponto, Ponto, Ponto] = [[0, 0, 164], [222, 10, 150], [222, 110, 150], [0, 120, 164]];
const [a, b, c, d]: [Ponto, Ponto, Ponto, Ponto] = [[24, 14, 80], [196, 20, 80], [196, 100, 80], [24, 106, 80]];

function grade(cima1: Ponto, cima2: Ponto, baixo1: Ponto, baixo2: Ponto, colunas: number) {
  const fios = Array.from({ length: colunas - 1 }, (_, i) => (i + 1) / colunas).map((t) => linha(entre(cima1, cima2, t), entre(baixo1, baixo2, t)));
  return [...fios, ...[0.25, 0.5, 0.75].map((t) => linha(entre(cima1, baixo1, t), entre(cima2, baixo2, t)))].join('');
}
const GRADE_FUNDO = grade(D, C, d, c, 11) + grade(A, D, a, d, 6);
const GRADE_FRENTE = grade(A, B, a, b, 11) + grade(B, C, b, c, 6);
const CHASSI: [Ponto, Ponto, Ponto, Ponto] = [[4, 8, 28], [200, 22, 28], [200, 98, 28], [4, 112, 28]];

const Roda = ({ em }: { em: Ponto }) => {
  const [x, y] = naTela(em);
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0V9" stroke="currentColor" strokeWidth="6" />
      <ellipse cy="15" rx="9" ry="10" fill="currentColor" />
      <ellipse cx="-1" cy="15" rx="4" ry="4.500" fill="var(--verde-medio)" />
    </g>
  );
};

function Bloco({ em: [x, y, z], medida: [l, p, h], cores }: { em: Ponto; medida: Ponto; cores: [frente: string, lado: string, topo: string] }) {
  return (
    <>
      <path fill={cores[0]} d={linha([x, y, z], [x + l, y, z], [x + l, y, z + h], [x, y, z + h])} />
      <path fill={cores[1]} d={linha([x + l, y, z], [x + l, y + p, z], [x + l, y + p, z + h], [x + l, y, z + h])} />
      <path fill={cores[2]} d={linha([x, y, z + h], [x + l, y, z + h], [x + l, y + p, z + h], [x, y + p, z + h])} />
    </>
  );
}

const Em = ({ ponto, children }: { ponto: Ponto; children: ReactNode }) => <g transform={`translate(${naTela(ponto).join(' ')})`}>{children}</g>;

const Leite = () => (
  <>
    <Bloco em={[136, 26, 82]} medida={[42, 42, 104]} cores={['var(--fundo)', 'var(--verde-sombra)', 'var(--fundo)']} />
    <path fill="var(--verde)" d={linha([136, 26, 82], [178, 26, 82], [178, 26, 146], [136, 26, 146])} />
    <path fill="var(--verde-escuro)" d={linha([178, 26, 82], [178, 68, 82], [178, 68, 146], [178, 26, 146])} />
    <path fill="var(--verde-nevoa)" d={linha([136, 26, 186], [178, 26, 186], [178, 47, 206], [136, 47, 206])} />
    <path fill="var(--verde-sombra)" d={linha([178, 26, 186], [178, 68, 186], [178, 47, 206])} />
    <path fill="var(--verde)" d={linha([136, 47, 206], [178, 47, 206], [178, 47, 218], [136, 47, 218])} />
  </>
);

const Paes = () => (
  <Em ponto={[66, 60, 146]}>
    {[[-16, -12], [2, 2], [20, 15]].map(([x, giro]) => (
      <g key={x} transform={`translate(${x} 10) rotate(${giro})`}>
        <rect x="-9" y="-72" width="18" height="90" rx="9" fill="var(--ambar)" />
        <path d="M-5-52 5-58M-5-36 5-42M-5-20 5-26" stroke="var(--ambar-nevoa)" strokeWidth="3.500" />
      </g>
    ))}
    <path d="M-34-12-26-6-18-12-10-6-2-12 6-6 14-12 22-6 32-12 27 50H-28Z" fill="var(--ambar-nevoa)" />
    <path d="M14-12 22-6 32-12 27 50H12Z" fill="var(--verde-nevoa)" />
  </Em>
);

const Frutas = () => (
  <>
    {([[196, 60, 142], [192, 70, 172], [122, 80, 172]] as Ponto[]).map((ponto, i) => (
      <Em key={i} ponto={ponto}>
        <circle r="17" fill={i === 1 ? 'var(--verde)' : 'var(--verde-medio)'} />
        <path d="M-9-5C-7-10-3-12 1-12" stroke="var(--fundo)" strokeWidth="3" />
        <path d="M1-15C2-21 6-24 11-24 11-18 7-15 1-15Z" fill="var(--verde-escuro)" />
      </Em>
    ))}
  </>
);

// Do fundo para a frente; o número é o nível em que o item cai no carrinho.
const CARGAS: [nivel: number, Item: () => ReactNode][] = [[2, Paes], [3, Frutas], [1, Leite]];

export function CarrinhoArte({ nivel }: { nivel: number }) {
  return (
    <svg className="carrinho-arte" viewBox="0 0 300 250" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g stroke="currentColor">
        <Roda em={CHASSI[3]} />
        <Roda em={CHASSI[2]} />
        <path d={linha(d, CHASSI[3]) + linha([176, 100, 80], CHASSI[2]) + linha(D, [-26, 120, 186])} strokeWidth="5" />
        <path d={linha(a, b, c, d) + 'Z'} fill="currentColor" fillOpacity=".3" strokeWidth="3" />
        <path d={GRADE_FUNDO} strokeWidth="1.500" opacity=".6" />
      </g>
      {CARGAS.map(([minimo, Item]) => nivel >= minimo && <g key={minimo} className="carga"><Item /></g>)}
      <g stroke="currentColor">
        <path d={GRADE_FRENTE} strokeWidth="2" />
        <path d={linha(a, b, c)} strokeWidth="4" />
        <path d={`${linha(A, B, C, D)}Z${linha(A, a)}${linha(B, b)}${linha(C, c)}`} strokeWidth="5" />
        <path d={`${linha(...CHASSI)}Z${linha(a, CHASSI[0])}${linha([176, 20, 80], CHASSI[1])}${linha(A, [-26, 0, 186])}`} strokeWidth="5" />
        <path d={linha([-26, -4, 186], [-26, 124, 186])} strokeWidth="13" />
        <path d={linha([-26, 14, 186], [-26, 106, 186])} stroke="var(--lima)" strokeWidth="8" />
      </g>
      <Roda em={CHASSI[0]} />
      <Roda em={CHASSI[1]} />
    </svg>
  );
}

const ICONES = {
  mais: 'M10 4v12M4 10h12',
  fechar: 'm5 5 10 10M15 5 5 15',
  microfone: 'M10 2.500a2.500 2.500 0 0 1 2.500 2.500v4.500a2.500 2.500 0 0 1-5 0V5A2.500 2.500 0 0 1 10 2.500ZM4.500 9.500a5.500 5.500 0 0 0 11 0M10 15v2.500',
  busca: 'M14.500 9a5.500 5.500 0 1 1-11 0 5.500 5.500 0 0 1 11 0ZM13.200 13.200 17 17',
  feito: 'm4.500 10.500 3.500 3.500 7.500-8',
  casa: 'M3 9.500 10 3.500l7 6V17H3zM8 17v-4.500h4V17',
  cesta: 'M2.500 8.500h15L16 16.500H4zM6 8.500 9 3M14 8.500 11 3',
  caixa: 'M3 6.500 10 3l7 3.500v7L10 17l-7-3.500zM3 6.500l7 3.500 7-3.500M10 10v7',
} as const;

export const Icone = ({ nome, tamanho = 20 }: { nome: keyof typeof ICONES; tamanho?: number }) => (
  <svg width={tamanho} height={tamanho} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONES[nome]} />
  </svg>
);

export const Estrela = ({ cheia }: { cheia: boolean }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill={cheia ? 'var(--ambar)' : 'none'} stroke={cheia ? 'var(--texto)' : 'var(--texto-suave)'} strokeWidth="1.800" strokeLinejoin="round" aria-hidden="true">
    <path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z" />
  </svg>
);
