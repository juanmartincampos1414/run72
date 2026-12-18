// pdf-lib es CommonJS y node no reconoce sus nombres: este puente los expone igual que Next.
import { createRequire } from "node:module";
export const { PDFDocument, StandardFonts, rgb } = createRequire(import.meta.url)("pdf-lib");
