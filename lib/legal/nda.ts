/**
 * Acuerdo de confidencialidad (NDA) estándar de RUN, reutilizable para
 * cualquier lead. Lo sirve `/proyecto/<slug>/nda` (imprimible / PDF) y se
 * completa solo con los datos del lead (nombre, empresa, proyecto).
 *
 * Mutuo: protege la información del cliente (su negocio, contenido, alumnos,
 * clientes, números) y la de RUN (propuesta, precios, código y demos).
 *
 * Datos legales de RUN: completarlos acá UNA vez y quedan para todos los NDA.
 * Si un campo está vacío, el documento deja una línea en blanco para
 * completar a mano al firmar.
 */
export const RUN_LEGAL = {
  /** Nombre comercial. */
  marca: "RUN",
  /** Razón social o titular (persona humana o jurídica). */
  titular: "JMC Group S.A.",
  /** CUIT / CUIL del titular. */
  cuit: "30-71603301-1",
  /** Domicilio legal. */
  domicilio: "",
  /** Ciudad cuyos tribunales ordinarios son competentes. */
  jurisdiccion: "",
  /** Persona que firma por RUN. */
  firmante: "",
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hola@run72.app",
} as const;

/** Años que siguen vigentes las obligaciones después de terminar la relación. */
export const NDA_ANIOS_VIGENCIA = 3;

export type NdaInput = {
  /** Nombre de la persona del lado del cliente. */
  clienteNombre: string;
  /** Empresa / marca del cliente (opcional). */
  clienteEmpresa?: string | null;
  /** Descripción corta del proyecto (ej "App HQ Universitario en Play Store y App Store"). */
  proyecto: string;
  /** Fecha de emisión ya formateada (ej "7 de diciembre de 2026"). */
  fecha: string;
};

export type NdaClause = { titulo: string; parrafos: string[] };

/** Arma las cláusulas del NDA con los datos del cliente. */
export function buildNda({ clienteEmpresa, proyecto }: NdaInput): NdaClause[] {
  const cliente = clienteEmpresa ? `EL CLIENTE (${clienteEmpresa})` : "EL CLIENTE";
  return [
    {
      titulo: "Objeto",
      parrafos: [
        `Las Partes están evaluando y, en su caso, llevando adelante el siguiente proyecto: "${proyecto}" (el "Proyecto"). Para eso van a intercambiar información que consideran reservada. Este Acuerdo regula cómo se protege esa información, tanto antes como durante y después de una eventual contratación.`,
      ],
    },
    {
      titulo: "Información Confidencial",
      parrafos: [
        `Es "Información Confidencial" toda información que una Parte (la "Parte Reveladora") comparta con la otra (la "Parte Receptora") con motivo del Proyecto, por cualquier medio (oral, escrito, digital, en reuniones o grabaciones), esté o no marcada como confidencial.`,
        `Incluye, entre otras: ideas y modelos de negocio; contenidos, materiales, cursos, videos y apuntes; datos de usuarios, alumnos, clientes y proveedores; métricas, precios, ingresos y estrategias comerciales; cuentas, accesos y credenciales; y, del lado de RUN, sus propuestas, cotizaciones, metodologías, diseños, demos y código fuente.`,
      ],
    },
    {
      titulo: "Exclusiones",
      parrafos: [
        "No es Información Confidencial la que la Parte Receptora pueda demostrar que: (a) ya era pública o pasa a serlo sin incumplimiento de este Acuerdo; (b) ya conocía legítimamente antes de recibirla; (c) recibió de un tercero sin obligación de reserva; (d) desarrolló por su cuenta sin usar la Información Confidencial; o (e) debe revelar por orden judicial o de autoridad competente, en cuyo caso avisará antes a la otra Parte (si la ley lo permite) y revelará solo lo estrictamente exigido.",
      ],
    },
    {
      titulo: "Obligaciones de las Partes",
      parrafos: [
        "La Parte Receptora se compromete a: (a) usar la Información Confidencial solo para el Proyecto; (b) no revelarla a terceros sin autorización previa y por escrito de la Parte Reveladora; (c) protegerla con al menos el mismo cuidado que usa con su propia información reservada, y nunca menos que un cuidado razonable; y (d) compartirla solo con las personas de su equipo o colaboradores que necesiten conocerla para el Proyecto, que estén obligados a una reserva equivalente a la de este Acuerdo y de cuyo cumplimiento la Parte Receptora es responsable.",
        `RUN no publicará ni mostrará el Proyecto, sus contenidos ni el nombre de ${cliente} en su portfolio, redes o material comercial sin autorización previa y por escrito de EL CLIENTE.`,
      ],
    },
    {
      titulo: "Datos personales",
      parrafos: [
        "Si para el Proyecto RUN accede a datos personales de usuarios, alumnos o clientes de EL CLIENTE, lo hará solo por cuenta y orden de EL CLIENTE y para prestar el servicio, aplicando medidas de seguridad adecuadas y cumpliendo la Ley 25.326 de Protección de Datos Personales y su normativa complementaria. No los usará para fines propios ni los cederá a terceros.",
      ],
    },
    {
      titulo: "Propiedad de la información y de los desarrollos",
      parrafos: [
        "Toda la Información Confidencial sigue siendo propiedad de la Parte Reveladora. Este Acuerdo no otorga licencia ni derecho alguno sobre ella, salvo usarla para el Proyecto.",
        "Si las Partes contratan el Proyecto, el código fuente, los diseños y demás entregables desarrollados específicamente para EL CLIENTE serán de titularidad de EL CLIENTE una vez cancelado el precio total acordado, y RUN le entregará el código y los accesos correspondientes. RUN conserva sus herramientas, librerías y conocimientos generales preexistentes o de uso general, siempre que no contengan Información Confidencial de EL CLIENTE.",
      ],
    },
    {
      titulo: "Devolución y destrucción",
      parrafos: [
        "Cuando termine la relación, o antes si la Parte Reveladora lo pide por escrito, la Parte Receptora devolverá o eliminará la Información Confidencial y sus copias, salvo lo que deba conservar por obligación legal, que seguirá protegido por este Acuerdo.",
      ],
    },
    {
      titulo: "Vigencia",
      parrafos: [
        `Este Acuerdo rige desde su firma y mientras dure la relación entre las Partes. Las obligaciones de confidencialidad siguen vigentes por ${NDA_ANIOS_VIGENCIA} (${NDA_ANIOS_VIGENCIA === 3 ? "tres" : NDA_ANIOS_VIGENCIA}) años después de terminada. En el caso de datos personales, credenciales y código fuente, siguen vigentes sin plazo.`,
      ],
    },
    {
      titulo: "Sin obligación de contratar",
      parrafos: [
        "Firmar este Acuerdo no obliga a ninguna de las Partes a contratar el Proyecto. Las condiciones comerciales (alcance, precio, plazos, pagos y garantía) se rigen por la propuesta aceptada y, en su caso, por el contrato que firmen las Partes.",
      ],
    },
    {
      titulo: "Incumplimiento",
      parrafos: [
        "La Parte que incumpla este Acuerdo responderá por los daños y perjuicios que cause a la otra, sin perjuicio de las demás acciones legales que correspondan, incluidas las medidas para hacer cesar el incumplimiento.",
      ],
    },
    {
      titulo: "Ley aplicable y jurisdicción",
      parrafos: [
        `Este Acuerdo se rige por las leyes de la República Argentina. Para cualquier controversia, las Partes se someten a los tribunales ordinarios de ${RUN_LEGAL.jurisdiccion || "______________________"}, con renuncia a cualquier otro fuero. Las comunicaciones pueden hacerse por correo electrónico a las direcciones que cada Parte informe.`,
      ],
    },
  ];
}
