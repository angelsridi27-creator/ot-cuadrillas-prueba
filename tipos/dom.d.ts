// El portal lee los formularios con e.target y querySelector sin decir qué tipo de elemento es
// (input, select, details…). Para no llenar el código de conversiones, acá se avisa a TypeScript
// que esos elementos pueden tener las propiedades de un campo de formulario.
// Esto afloja solo lo del navegador (DOM): los datos del portal (OT, remitos, usuarios…) se revisan igual.

interface EventTarget {
  value?: string; checked?: boolean; files?: FileList | null; type?: string; open?: boolean; name?: string;
  disabled?: boolean; hidden?: boolean; dataset?: DOMStringMap;
  closest?(selectores: string): HTMLElement | null;
  matches?(selectores: string): boolean;
  focus?(): void;
}
interface Element {
  value?: string; checked?: boolean; open?: boolean; disabled?: boolean; hidden?: boolean; content?: string;
  dataset?: DOMStringMap; selectionStart?: number | null;
  focus?(): void; reset?(): void;
  setSelectionRange?(inicio: number, fin: number): void;
}

// FormData.get devuelve texto en todos los formularios del portal (no se suben archivos con FormData)
interface FormData { get(name: string): string | null; }

// Safari en iPhone: indica si la app está instalada en la pantalla de inicio
interface Navigator { standalone?: boolean; }
