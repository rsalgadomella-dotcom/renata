const TIPOS_PERMITIDOS = ['application/pdf', 'image/jpeg', 'image/png']
const TAMANIO_MAXIMO_BYTES = 5 * 1024 * 1024

export function verificarFormato(input: {
  nombreArchivo: string
  tamanioBytes: number
  tipoMime: string
}): { verificado: boolean; mensaje: string } {
  if (input.tamanioBytes === 0) {
    return { verificado: false, mensaje: 'El archivo está vacío.' }
  }
  if (!TIPOS_PERMITIDOS.includes(input.tipoMime)) {
    return {
      verificado: false,
      mensaje: 'Formato no soportado. Solo se aceptan PDF, JPG o PNG.',
    }
  }
  if (input.tamanioBytes > TAMANIO_MAXIMO_BYTES) {
    return { verificado: false, mensaje: 'El archivo supera el tamaño máximo de 5 MB.' }
  }
  return {
    verificado: true,
    mensaje: 'Verificación asistida de formato aprobada. Sujeto a validación final humana.',
  }
}
