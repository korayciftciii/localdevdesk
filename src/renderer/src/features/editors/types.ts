export type EditorProps = {
  name: string
  data: Uint8Array
  onDirty: () => void
  /** Editör hazır olunca kaydedilecek içeriği üreten işlevi verir. */
  register: (serialize: () => Promise<Uint8Array>) => void
}
