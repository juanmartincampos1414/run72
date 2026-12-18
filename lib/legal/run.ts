/**
 * Datos legales de RUN. Se completan acá UNA vez y los usan todos los acuerdos (incluido el NDA).
 * Si un campo está vacío, el documento deja el lugar para completarlo.
 */
export const RUN_LEGAL = {
  /** Nombre comercial. */
  marca: "RUN",
  /** Razón social. */
  titular: "Flips SRL",
  cuit: "30-71915647-5",
  domicilio: "Húsares 2248, Ciudad Autónoma de Buenos Aires",
  /** Ciudad cuyos tribunales ordinarios son competentes. */
  jurisdiccion: "",
  /** Persona que firma por RUN. */
  firmante: "",
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hola@run72.app",
} as const;
