/**
 * Turns the LaTeX in cards and answers into text a student can read.
 *
 * The model writes maths the way papers do: `$h'(x) = f'(x) \cdot g(x)$`.
 * Shown as is, the student reads dollar signs and backslashes. This rewrites
 * the maths parts with real symbols — `h′(x) = f′(x) · g(x)` — in the app's
 * own font, offline, with nothing to download.
 *
 * It is a display step only. The stored text is untouched, so the server's
 * check that a quote really comes from the page still runs on the original.
 *
 * What it can't do is two-dimensional layout: a fraction becomes `a/b`, not
 * one line stacked over another. That was the trade-off chosen over a full
 * typesetter (D-063).
 */

/** U+2060 WORD JOINER: no width, but no line break either side. */
export const JOIN = '\u2060';

const SYMBOLS: Record<string, string> = {
  // operators and relations
  cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓', ast: '∗', star: '⋆',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', ne: '≠', approx: '≈', sim: '∼',
  simeq: '≃', cong: '≅', equiv: '≡', propto: '∝', ll: '≪', gg: '≫',
  to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔', mapsto: '↦',
  Rightarrow: '⇒', implies: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', iff: '⇔',
  infty: '∞', partial: '∂', nabla: '∇', int: '∫', iint: '∬', iiint: '∭', oint: '∮',
  sum: 'Σ', prod: '∏', in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆',
  supset: '⊃', supseteq: '⊇', cup: '∪', cap: '∩', setminus: '∖', emptyset: '∅',
  varnothing: '∅', forall: '∀', exists: '∃', neg: '¬', lnot: '¬', land: '∧',
  wedge: '∧', lor: '∨', vee: '∨', perp: '⊥', parallel: '∥', angle: '∠',
  triangle: '△', degree: '°', circ: '∘', bullet: '•', prime: '′',
  ldots: '…', dots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱',
  langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉',
  mid: '|', vert: '|', Vert: '‖', lvert: '|', rvert: '|', backslash: '\\',
  hbar: 'ℏ', ell: 'ℓ', Re: 'ℜ', Im: 'ℑ', aleph: 'ℵ',
  // Greek
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ', rho: 'ρ',
  varrho: 'ϱ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'φ',
  varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ',
  Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  // spacing: LaTeX's thin, medium and wide spaces
  ',': ' ', ':': ' ', ';': ' ', ' ': ' ', quad: ' ', qquad: '  ', '!': '',
  // escaped characters
  '{': '{', '}': '}', '%': '%', '&': '&', '#': '#', _: '_', $: '$',
};

/** Words LaTeX sets upright, like sin and log: written as the word. */
const NAMED = new Set([
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan',
  'sinh', 'cosh', 'tanh', 'log', 'ln', 'lg', 'exp', 'lim', 'max', 'min',
  'sup', 'inf', 'det', 'dim', 'ker', 'deg', 'gcd', 'arg', 'Pr', 'mod', 'bmod',
]);

/** Commands whose argument is just text in another style. */
const STYLE = new Set([
  'text', 'textrm', 'textit', 'textbf', 'mathrm', 'mathit', 'mathbf', 'mathsf',
  'mathtt', 'mathcal', 'mathbb', 'mathfrak', 'boldsymbol', 'bm', 'operatorname',
  'emph', 'mbox', 'displaystyle', 'textstyle', 'vec', 'hat', 'bar', 'overline',
  'underline', 'tilde', 'dot', 'ddot', 'widehat', 'widetilde', 'overrightarrow',
]);

/** Accents that have a combining character, so `\vec{v}` keeps its arrow. */
const ACCENT: Record<string, string> = {
  vec: '⃗', hat: '̂', bar: '̄', overline: '̅', tilde: '̃',
  dot: '̇', ddot: '̈', widehat: '̂', widetilde: '̃',
  overrightarrow: '⃗',
};

const SUP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷',
  '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
  a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ', j: 'ʲ',
  k: 'ᵏ', l: 'ˡ', m: 'ᵐ', n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ',
  v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ', T: 'ᵀ', '°': '°', '′': '′', '∘': '°',
  ' ': '',
};

const SUB: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇',
  '8': '₈', '9': '₉', '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎',
  a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ',
  p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ', ' ': '',
};

/** Every character mapped, or null if any one has no small form. */
function script(text: string, table: Record<string, string>): string | null {
  let out = '';
  for (const ch of text) {
    const m = table[ch];
    if (m === undefined) return null;
    out += m;
  }
  return out;
}

/** True when `s` reads as one unit and needs no brackets around it. */
function atomic(s: string): boolean {
  return /^[A-Za-z0-9.′α-ωΑ-Ω∞]+$/.test(s) || /^\(.*\)$/.test(s) || /^√/.test(s);
}

const wrap = (s: string) => (atomic(s) ? s : `(${s})`);

/** Converts one maths expression (the part between the delimiters). */
export function latexToText(src: string): string {
  let i = 0;

  /** Reads `{...}` as a group, or else a single token. */
  function arg(): string {
    while (src[i] === ' ') i++;
    if (src[i] === '{') {
      i++;
      const out = expr('}');
      i++; // the closing brace
      return out;
    }
    if (src[i] === '\\') return command();
    const ch = src[i] ?? '';
    i += ch.length ? 1 : 0;
    return ch;
  }

  /** An optional `[...]` argument, as in `\sqrt[3]{x}`. */
  function optional(): string | null {
    if (src[i] !== '[') return null;
    const end = src.indexOf(']', i);
    if (end < 0) return null;
    const out = latexToText(src.slice(i + 1, end));
    i = end + 1;
    return out;
  }

  function command(): string {
    i++; // the backslash
    const m = /^[A-Za-z]+/.exec(src.slice(i));
    const name = m ? m[0] : src[i] ?? '';
    i += name.length;

    if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
      const top = arg();
      const bottom = arg();
      return `${wrap(top)}/${wrap(bottom)}`;
    }
    if (name === 'sqrt') {
      const n = optional();
      const body = arg();
      const root = n === '3' ? '∛' : n === '4' ? '∜' : n ? `${script(n, SUP) ?? n}√` : '√';
      return `${root}${wrap(body)}`;
    }
    if (name === 'binom') {
      const n = arg();
      const k = arg();
      return `C(${n}, ${k})`;
    }
    if (name === 'left' || name === 'right' || name === 'big' || name === 'Big' || name === 'bigg' || name === 'Bigg') {
      // \left( is just a bracket sized to fit; \left. is an invisible one.
      while (src[i] === ' ') i++;
      if (src[i] === '.') {
        i++;
        return '';
      }
      return src[i] === '\\' ? command() : src[i++] ?? '';
    }
    if (name in ACCENT) {
      const body = arg();
      return [...body].length === 1 ? body + ACCENT[name] : body;
    }
    if (STYLE.has(name)) return arg();
    if (NAMED.has(name)) return name;
    if (name in SYMBOLS) return SYMBOLS[name];
    return name; // unknown: the word is better than a backslash
  }

  /** Superscript or subscript of what came just before. */
  function attach(base: string, table: Record<string, string>, mark: string): string {
    const raw = arg();
    const small = script(raw, table);
    if (small !== null) return base + small;
    // `\lim_{x \to 0}` and `\sum_{i=1}^{n}`: say what the limits are.
    return `${base}${mark}(${raw})`;
  }

  function expr(until?: string): string {
    let out = '';
    while (i < src.length) {
      const ch = src[i];
      if (until && ch === until) break;
      if (ch === '\\') out += command();
      else if (ch === '{') {
        i++;
        out += expr('}');
        i++;
      } else if (ch === '}') i++; // stray closing brace
      else if (ch === '^') {
        i++;
        out = attach(out, SUP, '^');
      } else if (ch === '_') {
        i++;
        out = attach(out, SUB, '_');
      } else if (ch === "'") {
        i++;
        out += '′';
      } else if (ch === '-') {
        i++;
        out += '−'; // a true minus sign, not a hyphen
      } else if (ch === '~') {
        i++;
        out += ' ';
      } else {
        out += ch;
        i++;
      }
    }
    return out;
  }

  return (
    expr()
      .replace(/′′/g, '″')
      .replace(/[ \t]{2,}/g, ' ')
      .trim()
      // An invisible word joiner after a prime: iOS otherwise breaks the
      // line between g′ and (x), as the first Simulator run showed.
      .replace(/([′″])/g, `$1${JOIN}`)
  );
}

/**
 * Finds the maths in ordinary text and converts only that. Delimiters:
 * `$$…$$`, `\[…\]`, `\(…\)` and `$…$`. A lone `$` stays a dollar sign: an
 * opening `$` must not be followed by a space, and a closing one must not
 * be preceded by a space or followed by a digit — so "$5 and $10" is money.
 */
export function mathText(text: string | null | undefined): string {
  if (!text) return text ?? '';
  if (!/[$\\]/.test(text)) return text;
  return text.replace(
    /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<![\\$])\$(?!\s)((?:\\\$|[^$\n])+?)(?<!\s)\$(?!\d)/g,
    (_, display, bracket, paren, inline) => latexToText(display ?? bracket ?? paren ?? inline),
  );
}
