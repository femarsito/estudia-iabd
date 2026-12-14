import { Pipe, PipeTransform, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Si el texto (ya escapado) es un término del glosario, lo convierte en botón que abre su explicación. */
const explainable = (html: string, inner: string, terms: string[]) => {
  const i = terms.indexOf(inner);
  return i < 0 ? html : `<button type="button" class="explain" data-term="${i}">${html}</button>`;
};

/** Escapa primero y después marca **negrita** y `código`, así nunca entra HTML del contenido. */
const inline = (s: string, terms: string[]) =>
  escape(s)
    // Una negrita con código dentro (**`pop(i)`**) se explica como un solo término, sin las comillas invertidas.
    .replace(/\*\*(.+?)\*\*/g, (_, t: string) =>
      explainable(`<strong>${t.replace(/`([^`]+)`/g, '<code>$1</code>')}</strong>`, t.replace(/`/g, ''), terms),
    )
    .replace(/`([^`]+)`/g, (_, t: string) => explainable(`<code>${t}</code>`, t, terms));

/** Agrupa las líneas seguidas con «- » en una lista y el resto en párrafos. */
function block(text: string, terms: string[]): string {
  const groups: { list: boolean; lines: string[] }[] = [];
  for (const line of text.split('\n')) {
    const list = line.startsWith('- ');
    const last = groups.at(-1);
    if (last?.list === list) last.lines.push(line);
    else groups.push({ list, lines: [line] });
  }
  return groups
    .map((g) =>
      g.list
        ? `<ul>${g.lines.map((l) => `<li>${inline(l.slice(2), terms)}</li>`).join('')}</ul>`
        : `<p>${g.lines.map((l) => inline(l, terms)).join('<br>')}</p>`,
    )
    .join('');
}

/** Formato mínimo del contenido: **negrita**, `código`, listas con «- » y párrafos; lo que esté en `terms` se puede tocar. */
export function richText(text: string | undefined, terms: readonly string[] = []): string {
  const escaped = terms.map(escape);
  return (text ?? '')
    .trim()
    .split(/\n\s*\n/)
    .map((b) => block(b, escaped))
    .join('');
}

@Pipe({ name: 'richText' })
export class RichTextPipe implements PipeTransform {
  transform(text: string | undefined): string {
    return richText(text);
  }
}

/**
 * Como richText, pero con los términos del glosario como botones. El sanitizador de Angular quitaría
 * el botón y su data-term; no hace falta porque richText escapa todo el contenido antes de marcar.
 */
@Pipe({ name: 'richTerms' })
export class RichTermsPipe implements PipeTransform {
  private readonly sanitizer = inject(DomSanitizer);

  transform(text: string | undefined, terms: readonly string[]): SafeHtml | string {
    return terms.length ? this.sanitizer.bypassSecurityTrustHtml(richText(text, terms)) : richText(text);
  }
}
