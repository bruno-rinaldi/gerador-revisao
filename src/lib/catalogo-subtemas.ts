export type GrandeAreaCanon =
  | "Clínica Médica"
  | "Cirurgia"
  | "Ginecologia e Obstetrícia"
  | "Pediatria"
  | "Medicina Preventiva"
  | "Outros";

export interface SubtemaCatalogo {
  slug: string;
  grande_area: GrandeAreaCanon;
  especialidade: string;
  bloco_tema: string;
  subtema: string;
  nivel_complexidade: 1 | 2 | 3;
  ordem_pedagogica: number;
}

type RawSubtemaTuple = readonly [
  GrandeAreaCanon,
  string, // especialidade
  string, // bloco_tema (53 blocos da Trilha ENARE)
  string, // subtema (coluna Tarefa — unidade do algoritmo)
  1 | 2 | 3, // nivel_complexidade
];

function toSlug(bloco: string, subtema: string): string {
  const base = `${bloco} ${subtema}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base;
}

// 202 subtemas teóricos extraídos fielmente da coluna "Tarefa" (Semanas 1 a 25) de TRILHA ENARE.
// Nível 1 (Sem 1-8): 77 | Nível 2 (Sem 9-17): 78 | Nível 3 (Sem 18-25): 47.
const RAW_SUBTEMAS: readonly RawSubtemaTuple[] = [
  // Semana 1 (8)
  ["Medicina Preventiva", "Atenção Básica", "ATENÇÃO BÁSICA", "Medicina de Família e Comunidade", 1],
  ["Medicina Preventiva", "Atenção Básica", "ATENÇÃO BÁSICA", "Atenção Primária à Saúde", 1],
  ["Medicina Preventiva", "Atenção Básica", "ATENÇÃO BÁSICA", "Saúde do idoso", 1],
  ["Cirurgia", "Abdome Agudo", "ABDOME AGUDO", "Urgências Abdominais - Abdome Agudo", 1],
  ["Cirurgia", "Abdome Agudo", "ABDOME AGUDO", "Abdome Agudo Inflamatório - Apendicite Aguda", 1],
  ["Cirurgia", "Abdome Agudo", "ABDOME AGUDO", "Abdome Agudo Inflamatório - Colecistite e Colangite Aguda", 1],
  ["Cirurgia", "Abdome Agudo", "ABDOME AGUDO", "Abdome Agudo Inflamatório - Diverticulite Aguda", 1],
  ["Cirurgia", "Abdome Agudo", "ABDOME AGUDO", "Pancreatite Aguda e Crônica (Pancreatites)", 1],

  // Semana 2 (9)
  ["Cirurgia", "Abdome Agudo", "ABDOME AGUDO", "Abdome Agudo Vascular", 1],
  ["Cirurgia", "Abdome Agudo", "ABDOME AGUDO", "Abdome Agudo Hemorrágico", 1],
  ["Cirurgia", "Abdome Agudo", "ABDOME AGUDO", "Abdome Agudo Perfurativo", 1],
  ["Cirurgia", "Abdome Agudo", "ABDOME AGUDO", "Abdome Agudo Obstrutivo", 1],
  ["Cirurgia", "Abdome Agudo", "ABDOME AGUDO", "Vesícula e Vias Biliares", 1],
  ["Cirurgia", "Abdome Agudo", "ABDOME AGUDO", "Abdome agudo em ginecologia", 1],
  ["Pediatria", "Imunizações", "IMUNIZAÇÕES", "Imunizações", 1],
  ["Medicina Preventiva", "Ética Médica", "ÉTICA MÉDICA", "Ética Médica", 1],
  ["Medicina Preventiva", "Ética Médica", "ÉTICA MÉDICA", "Bases de saúde do trabalhador (Acidente de Trabalho)", 1],

  // Semana 3 (10)
  ["Ginecologia e Obstetrícia", "Ginecologia", "GINECOLOGIA GERAL", "Ciclo Menstrual", 1],
  ["Ginecologia e Obstetrícia", "Ginecologia", "GINECOLOGIA GERAL", "Amenorreia", 1],
  ["Ginecologia e Obstetrícia", "Ginecologia", "GINECOLOGIA GERAL", "Sangramento uterino anormal", 1],
  ["Ginecologia e Obstetrícia", "Ginecologia", "GINECOLOGIA GERAL", "Miomatose uterina", 1],
  ["Ginecologia e Obstetrícia", "Ginecologia", "GINECOLOGIA GERAL", "Síndrome dos Ovários Policísticos", 1],
  ["Ginecologia e Obstetrícia", "Ginecologia", "GINECOLOGIA GERAL", "Endometriose", 1],
  ["Ginecologia e Obstetrícia", "Ginecologia", "GINECOLOGIA GERAL", "Adenomiose", 1],
  ["Medicina Preventiva", "Vigilância e Prevenção", "VIGILÂNCIA E PREVENÇÃO", "Processo Saúde-Doença", 1],
  ["Medicina Preventiva", "Vigilância e Prevenção", "VIGILÂNCIA E PREVENÇÃO", "Vigilância em Saúde", 1],
  ["Medicina Preventiva", "Vigilância e Prevenção", "VIGILÂNCIA E PREVENÇÃO", "Sistemas de Informação em Saúde", 1],

  // Semana 4 (8)
  ["Ginecologia e Obstetrícia", "Obstetrícia", "PRÉ-NATAL", "Modificações fisiológicas da gestação", 1],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "PRÉ-NATAL", "Pré-Natal", 1],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "PRÉ-NATAL", "Gestação múltipla", 1],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "PRÉ-NATAL", "Aloimunização Materna e Doença Hemolítica Perinatal", 1],
  ["Cirurgia", "Trauma", "TRAUMA", "Trauma - Avaliação Inicial, Vias Aéreas e Trauma Torácico", 1],
  ["Cirurgia", "Trauma", "TRAUMA", "Trauma Abdominal e Pélvico", 1],
  ["Cirurgia", "Trauma", "TRAUMA", "Trauma - Choque", 1],
  ["Cirurgia", "Trauma", "TRAUMA", "Queimaduras e Trauma Elétrico", 1],

  // Semana 5 (13)
  ["Clínica Médica", "Cardiologia", "CARDIOLOGIA 01", "Hipertensão Arterial Sistêmica (Parte 1): Diagnóstico e Estratificação", 1],
  ["Clínica Médica", "Cardiologia", "CARDIOLOGIA 01", "Hipertensão Arterial Sistêmica (Parte 2): Tratamento", 1],
  ["Clínica Médica", "Cardiologia", "CARDIOLOGIA 01", "Hipertensão Arterial Sistêmica (Parte 3): Secundária e Crise Hipertensiva", 1],
  ["Clínica Médica", "Cardiologia", "CARDIOLOGIA 01", "Insuficiência Cardíaca (Parte 1): Classificação e Diagnóstico", 1],
  ["Clínica Médica", "Cardiologia", "CARDIOLOGIA 01", "Insuficiência Cardíaca (Parte 2): Tratamento", 1],
  ["Clínica Médica", "Cardiologia", "CARDIOLOGIA 01", "Insuficiência Cardíaca Aguda", 1],
  ["Clínica Médica", "Cardiologia", "CARDIOLOGIA 01", "Choque", 1],
  ["Pediatria", "Puericultura", "PUERICULTURA", "Crescimento", 1],
  ["Pediatria", "Puericultura", "PUERICULTURA", "Desenvolvimento Neuropsicomotor (DNPM)", 1],
  ["Pediatria", "Puericultura", "PUERICULTURA", "Aleitamento materno", 1],
  ["Pediatria", "Puericultura", "PUERICULTURA", "Puberdade", 1],
  ["Pediatria", "Puericultura", "PUERICULTURA", "Obesidade infantil", 1],
  ["Pediatria", "Puericultura", "PUERICULTURA", "Tópicos em pediatria", 1],

  // Semana 6 (7)
  ["Cirurgia", "Temas Gerais em Cirurgia", "TEMAS GERAIS EM CIRURGIA", "Temas Gerais em Cirurgia", 1],
  ["Cirurgia", "Temas Gerais em Cirurgia", "TEMAS GERAIS EM CIRURGIA", "Cicatrização de Feridas", 1],
  ["Cirurgia", "Temas Gerais em Cirurgia", "TEMAS GERAIS EM CIRURGIA", "Medicina Perioperatória", 1],
  ["Cirurgia", "Temas Gerais em Cirurgia", "TEMAS GERAIS EM CIRURGIA", "Complicações Pós-Operatórias", 1],
  ["Cirurgia", "Temas Gerais em Cirurgia", "TEMAS GERAIS EM CIRURGIA", "Resposta Endocrinometabólica ao Trauma", 1],
  ["Medicina Preventiva", "Medidas de Associação", "MEDIDAS DE ASSOCIAÇÃO", "Pesquisa Epidemiológica e Medidas de Associação", 1],
  ["Medicina Preventiva", "Medidas de Associação", "MEDIDAS DE ASSOCIAÇÃO", "Testes Diagnósticos", 1],

  // Semana 7 (9)
  ["Ginecologia e Obstetrícia", "Ginecologia", "INFECÇÕES GINECOLÓGICAS", "Vulvovaginites", 1],
  ["Ginecologia e Obstetrícia", "Ginecologia", "INFECÇÕES GINECOLÓGICAS", "Úlceras Genitais", 1],
  ["Ginecologia e Obstetrícia", "Ginecologia", "INFECÇÕES GINECOLÓGICAS", "Doença Inflamatória Pélvica (DIP)", 1],
  ["Ginecologia e Obstetrícia", "Ginecologia", "INFECÇÕES GINECOLÓGICAS", "Assistência à Vítima de Violência Sexual", 1],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "DOENÇAS RELACIONADAS À GESTAÇÃO", "Vitalidade Fetal", 1],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "DOENÇAS RELACIONADAS À GESTAÇÃO", "Diabetes Mellitus na Gestação", 1],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "DOENÇAS RELACIONADAS À GESTAÇÃO", "Síndromes Hipertensivas na Gestação", 1],
  ["Pediatria", "Cardiopediatria", "CARDIOPEDIATRIA", "Cardiopatias Congênitas", 1],
  ["Pediatria", "Cardiopediatria", "CARDIOPEDIATRIA", "Febre reumática", 1],

  // Semana 8 (13)
  ["Outros", "Psiquiatria", "PSIQUIATRIA", "Intoxicações Exógenas", 1],
  ["Outros", "Psiquiatria", "PSIQUIATRIA", "Dependência Química", 1],
  ["Outros", "Psiquiatria", "PSIQUIATRIA", "Psicofarmacologia", 1],
  ["Outros", "Psiquiatria", "PSIQUIATRIA", "Transtornos Psicóticos", 1],
  ["Outros", "Psiquiatria", "PSIQUIATRIA", "Transtornos do Humor", 1],
  ["Outros", "Psiquiatria", "PSIQUIATRIA", "Psiquiatria Infantil", 1],
  ["Ginecologia e Obstetrícia", "Ginecologia", "COLO UTERINO, ENDOMÉTRIO E OVÁRIOS", "Rastreamento do Câncer de Colo Uterino", 1],
  ["Ginecologia e Obstetrícia", "Ginecologia", "COLO UTERINO, ENDOMÉTRIO E OVÁRIOS", "Câncer de Colo Uterino", 1],
  ["Ginecologia e Obstetrícia", "Ginecologia", "COLO UTERINO, ENDOMÉTRIO E OVÁRIOS", "Câncer do Corpo do Útero", 1],
  ["Ginecologia e Obstetrícia", "Ginecologia", "COLO UTERINO, ENDOMÉTRIO E OVÁRIOS", "Tumores Anexiais e Câncer de Ovário", 1],
  ["Clínica Médica", "Infectologia", "INFECTOLOGIA 01", "Sífilis e outras ISTs", 1],
  ["Clínica Médica", "Infectologia", "INFECTOLOGIA 01", "HIV", 1],
  ["Clínica Médica", "Infectologia", "INFECTOLOGIA 01", "Tuberculose", 1],

  // Semana 9 (12) — Início Nível 2
  ["Pediatria", "Pneumopediatria", "PNEUMOPEDIATRIA", "Bronquiolite", 2],
  ["Pediatria", "Pneumopediatria", "PNEUMOPEDIATRIA", "Coqueluche", 2],
  ["Pediatria", "Pneumopediatria", "PNEUMOPEDIATRIA", "Pneumonias na Infância", 2],
  ["Pediatria", "Pneumopediatria", "PNEUMOPEDIATRIA", "Infecções de Vias Aéreas Superiores - Parte II", 2],
  ["Pediatria", "Pneumopediatria", "PNEUMOPEDIATRIA", "Asma (Pediatria)", 2],
  ["Pediatria", "Pneumopediatria", "PNEUMOPEDIATRIA", "Tuberculose na infância", 2],
  ["Pediatria", "Pneumopediatria", "PNEUMOPEDIATRIA", "Fibrose cística", 2],
  ["Cirurgia", "Cirurgia do Trato Digestivo", "CIRURGIA DO TRATO DIGESTIVO", "Hérnias de parede abdominal", 2],
  ["Cirurgia", "Cirurgia do Trato Digestivo", "CIRURGIA DO TRATO DIGESTIVO", "Cirurgia Bariátrica e Metabólica", 2],
  ["Cirurgia", "Cirurgia do Trato Digestivo", "CIRURGIA DO TRATO DIGESTIVO", "Proctologia", 2],
  ["Cirurgia", "Cirurgia do Trato Digestivo", "CIRURGIA DO TRATO DIGESTIVO", "Polipose Intestinal e Câncer Colorretal", 2],
  ["Cirurgia", "Cirurgia do Trato Digestivo", "CIRURGIA DO TRATO DIGESTIVO", "Neoplasias de Estômago e Esôfago", 2],

  // Semana 11 (9)
  ["Ginecologia e Obstetrícia", "Obstetrícia", "PARTO", "Assistência ao Parto", 2],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "PARTO", "Partograma e Distócias", 2],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "PARTO", "Parto Vaginal Operatório", 2],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "PARTO", "Indução do Parto e Pós-Datismo", 2],
  ["Pediatria", "Neonatologia", "NEONATOLOGIA", "Reanimação Neonatal", 2],
  ["Pediatria", "Neonatologia", "NEONATOLOGIA", "Cuidados Neonatais", 2],
  ["Pediatria", "Neonatologia", "NEONATOLOGIA", "Icterícia e Sepse Neonatal", 2],
  ["Pediatria", "Neonatologia", "NEONATOLOGIA", "Infecções Congênitas", 2],
  ["Pediatria", "Neonatologia", "NEONATOLOGIA", "Sífilis Congênita", 2],

  // Semana 12 (10)
  ["Medicina Preventiva", "Epidemiologia", "EPIDEMIOLOGIA", "Medidas de Saúde Coletiva - Parte I: Indicadores de Morbidade", 2],
  ["Medicina Preventiva", "Epidemiologia", "EPIDEMIOLOGIA", "Medidas de Saúde Coletiva - Parte II: Indicadores de Mortalidade", 2],
  ["Medicina Preventiva", "Epidemiologia", "EPIDEMIOLOGIA", "Medidas de Saúde Coletiva - Parte III: Indicadores Demográficos e Transição", 2],
  ["Clínica Médica", "Gastroenterologia", "GASTROENTEROLOGIA", "Síndrome do intestino irritável", 2],
  ["Clínica Médica", "Gastroenterologia", "GASTROENTEROLOGIA", "Doença do refluxo gastroesofágico", 2],
  ["Clínica Médica", "Gastroenterologia", "GASTROENTEROLOGIA", "Doença Inflamatória Intestinal", 2],
  ["Clínica Médica", "Gastroenterologia", "GASTROENTEROLOGIA", "Neoplasias Pancreáticas", 2],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "SANGRAMENTOS DA GESTAÇÃO", "Sangramentos da Primeira Metade", 2],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "SANGRAMENTOS DA GESTAÇÃO", "Sangramentos da Segunda Metade", 2],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "SANGRAMENTOS DA GESTAÇÃO", "Hemorragia Pós-Parto", 2],

  // Semana 13 (11)
  ["Clínica Médica", "Cardiologia", "CARDIOLOGIA 02", "Parada Cardiorrespiratória", 2],
  ["Clínica Médica", "Cardiologia", "CARDIOLOGIA 02", "Fibrilação e Flutter Atrial", 2],
  ["Clínica Médica", "Cardiologia", "CARDIOLOGIA 02", "Taquiarritmias", 2],
  ["Clínica Médica", "Cardiologia", "CARDIOLOGIA 02", "Doença Arterial Coronariana Estável (DAC Estável)", 2],
  ["Clínica Médica", "Cardiologia", "CARDIOLOGIA 02", "SCASSST - Síndrome Coronária Aguda Sem Supra de ST", 2],
  ["Clínica Médica", "Cardiologia", "CARDIOLOGIA 02", "IAMCSSST - Infarto Agudo do Miocárdio com Supra de ST", 2],
  ["Clínica Médica", "Neurologia", "NEUROLOGIA 01", "Traumatismo Cranioencefálico", 2],
  ["Clínica Médica", "Neurologia", "NEUROLOGIA 01", "Acidente Vascular Encefálico", 2],
  ["Clínica Médica", "Neurologia", "NEUROLOGIA 01", "Epilepsias", 2],
  ["Ginecologia e Obstetrícia", "Ginecologia", "MASTOLOGIA", "Rastreamento de Câncer de Mama", 2],
  ["Ginecologia e Obstetrícia", "Ginecologia", "MASTOLOGIA", "Câncer de mama", 2],

  // Semana 14 (9)
  ["Cirurgia", "Cirurgia Infantil", "CIRURGIA INFANTIL", "Cirurgia infantil I", 2],
  ["Cirurgia", "Cirurgia Infantil", "CIRURGIA INFANTIL", "Cirurgia infantil II", 2],
  ["Cirurgia", "Cirurgia Infantil", "CIRURGIA INFANTIL", "Cirurgia infantil III", 2],
  ["Pediatria", "Gastropediatria", "GASTROPEDIATRIA", "Diarreia", 2],
  ["Pediatria", "Gastropediatria", "GASTROPEDIATRIA", "Constipação Intestinal", 2],
  ["Pediatria", "Gastropediatria", "GASTROPEDIATRIA", "Alergia Alimentar", 2],
  ["Clínica Médica", "Infectologia", "INFECTOLOGIA 02", "Arboviroses", 2],
  ["Clínica Médica", "Infectologia", "INFECTOLOGIA 02", "Leptospirose", 2],
  ["Clínica Médica", "Infectologia", "INFECTOLOGIA 02", "Síndromes Febris Íctero-hemorrágicas", 2],

  // Semana 15 (10)
  ["Pediatria", "Doenças Exantemáticas", "DOENÇAS EXANTEMÁTICAS", "Doenças exantemáticas", 2],
  ["Pediatria", "Doenças Exantemáticas", "DOENÇAS EXANTEMÁTICAS", "Doença de Kawasaki", 2],
  ["Pediatria", "Doenças Exantemáticas", "DOENÇAS EXANTEMÁTICAS", "Púrpura de Henoch-Schönlein", 2],
  ["Clínica Médica", "Endocrinologia", "ENDOCRINOLOGIA 01", "Introdução ao Diabetes Mellitus", 2],
  ["Clínica Médica", "Endocrinologia", "ENDOCRINOLOGIA 01", "Diabetes Mellitus Tipo 2", 2],
  ["Clínica Médica", "Endocrinologia", "ENDOCRINOLOGIA 01", "Diabetes Mellitus - Complicações Agudas", 2],
  ["Clínica Médica", "Endocrinologia", "ENDOCRINOLOGIA 01", "Diabetes Mellitus - Complicações Crônicas", 2],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "INFECÇÕES NA GESTAÇÃO", "Infecções Congênitas na Gestação", 2],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "INFECÇÕES NA GESTAÇÃO", "Sífilis na Gestação e Sífilis Congênita", 2],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "INFECÇÕES NA GESTAÇÃO", "Infecção Puerperal", 2],

  // Semana 16 (9)
  ["Clínica Médica", "Hematologia", "HEMATOLOGIA 01", "Leucemias Agudas", 2],
  ["Clínica Médica", "Hematologia", "HEMATOLOGIA 01", "Leucemias Crônicas, Linfomas, Mielodisplasias e Mieloproliferações", 2],
  ["Clínica Médica", "Hematologia", "HEMATOLOGIA 01", "Mieloma Múltiplo (Gamopatias Monoclonais)", 2],
  ["Clínica Médica", "Hematologia", "HEMATOLOGIA 01", "Medicina Transfusional", 2],
  ["Ginecologia e Obstetrícia", "Ginecologia", "GINECOLOGIA PÓS-MENOPAUSA", "Climatério e Terapia Hormonal", 2],
  ["Ginecologia e Obstetrícia", "Ginecologia", "GINECOLOGIA PÓS-MENOPAUSA", "Incontinência Urinária", 2],
  ["Clínica Médica", "Dermatologia", "DERMATOLOGIA", "Oncologia Cutânea", 2],
  ["Clínica Médica", "Dermatologia", "DERMATOLOGIA", "Dermatoses Infecciosas", 2],
  ["Clínica Médica", "Dermatologia", "DERMATOLOGIA", "Hanseníase", 2],

  // Semana 17 (8)
  ["Ginecologia e Obstetrícia", "Ginecologia", "PLANEJAMENTO FAMILIAR", "Planejamento Familiar", 2],
  ["Ginecologia e Obstetrícia", "Ginecologia", "PLANEJAMENTO FAMILIAR", "Infertilidade Conjugal", 2],
  ["Medicina Preventiva", "SUS", "SUS", "Princípios e Diretrizes do SUS", 2],
  ["Medicina Preventiva", "SUS", "SUS", "Processos de Descentralização e Regionalização do SUS", 2],
  ["Medicina Preventiva", "SUS", "SUS", "Financiamento em Saúde", 2],
  ["Clínica Médica", "Endocrinologia", "ENDOCRINOLOGIA 02", "Nódulos de Tireoide, Câncer de Tireoide e Tireoidectomia", 2],
  ["Clínica Médica", "Endocrinologia", "ENDOCRINOLOGIA 02", "Tireoide - Hipotireoidismo", 2],
  ["Clínica Médica", "Endocrinologia", "ENDOCRINOLOGIA 02", "Tireoide - Tireotoxicose e Crise Tireotóxica", 2],

  // Semana 18 (8) — Início Nível 3
  ["Clínica Médica", "Pneumologia", "PNEUMOLOGIA", "Neoplasias Pulmonares", 3],
  ["Clínica Médica", "Pneumologia", "PNEUMOLOGIA", "Miscelânea (Interstício, Bronquiectasias, Hipertensão Pulmonar e Pneumotórax)", 3],
  ["Clínica Médica", "Pneumologia", "PNEUMOLOGIA", "Asma", 3],
  ["Clínica Médica", "Pneumologia", "PNEUMOLOGIA", "Pneumologia Intensiva", 3],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "PARTO PREMATURO", "TPP - Prematuridade e Trabalho de Parto Prematuro", 3],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "PARTO PREMATURO", "Rotura Prematura de Membranas (RPM)", 3],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "PARTO PREMATURO", "Alteração do Volume de Líquido Amniótico", 3],
  ["Ginecologia e Obstetrícia", "Obstetrícia", "PARTO PREMATURO", "Restrição de Crescimento Fetal e Óbito Fetal", 3],

  // Semana 19 (11)
  ["Clínica Médica", "Neurologia", "NEUROLOGIA 02", "Doenças Neuromusculares", 3],
  ["Clínica Médica", "Neurologia", "NEUROLOGIA 02", "Distúrbios do Movimento", 3],
  ["Clínica Médica", "Neurologia", "NEUROLOGIA 02", "Demências", 3],
  ["Clínica Médica", "Hepatologia", "HEPATOLOGIA", "Hepatites Virais", 3],
  ["Clínica Médica", "Hepatologia", "HEPATOLOGIA", "Hepatites Autoimunes", 3],
  ["Clínica Médica", "Hepatologia", "HEPATOLOGIA", "Tumores Hepáticos", 3],
  ["Clínica Médica", "Hepatologia", "HEPATOLOGIA", "Cirrose Hepática", 3],
  ["Clínica Médica", "Infectologia", "INFECTOLOGIA 03", "Antibióticos", 3],
  ["Clínica Médica", "Infectologia", "INFECTOLOGIA 03", "Pneumonias Bacterianas", 3],
  ["Clínica Médica", "Infectologia", "INFECTOLOGIA 03", "Meningites", 3],
  ["Clínica Médica", "Infectologia", "INFECTOLOGIA 03", "Sepse", 3],

  // Semana 21 (5)
  ["Clínica Médica", "Nefrologia", "NEFROLOGIA 01", "Lesão Renal Aguda (LRA)", 3],
  ["Clínica Médica", "Nefrologia", "NEFROLOGIA 01", "Doenças Glomerulares", 3],
  ["Clínica Médica", "Reumatologia", "REUMATOLOGIA 01", "Doenças Inflamatórias do Tecido Conjuntivo II", 3],
  ["Clínica Médica", "Reumatologia", "REUMATOLOGIA 01", "Doenças Autoimunes do Tecido Conjuntivo", 3],
  ["Clínica Médica", "Reumatologia", "REUMATOLOGIA 01", "Vasculites", 3],

  // Semana 22 (6)
  ["Pediatria", "Emergências Pediátricas", "EMERGÊNCIAS PEDIÁTRICAS", "Emergências pediátricas", 3],
  ["Pediatria", "Emergências Pediátricas", "EMERGÊNCIAS PEDIÁTRICAS", "Anafilaxia e Urticária", 3],
  ["Pediatria", "Emergências Pediátricas", "EMERGÊNCIAS PEDIÁTRICAS", "Convulsão Febril", 3],
  ["Clínica Médica", "Reumatologia", "REUMATOLOGIA 02", "Espondiloartrites", 3],
  ["Clínica Médica", "Reumatologia", "REUMATOLOGIA 02", "Artrite Reumatoide", 3],
  ["Clínica Médica", "Reumatologia", "REUMATOLOGIA 02", "Artrites Microcristalinas", 3],

  // Semana 23 (5)
  ["Outros", "Ortopedia", "ORTOPEDIA", "Fraturas e Luxações", 3],
  ["Outros", "Ortopedia", "ORTOPEDIA", "Fratura Exposta", 3],
  ["Outros", "Ortopedia", "ORTOPEDIA", "Doenças da Coluna Vertebral", 3],
  ["Outros", "Ortopedia", "ORTOPEDIA", "Quadril Pediátrico", 3],
  ["Outros", "Ortopedia", "ORTOPEDIA", "Ombro e Joelho Pediátrico", 3],

  // Semana 24 (5)
  ["Clínica Médica", "Hematologia", "HEMATOLOGIA 02", "Introdução ao Estudo das Anemias", 3],
  ["Clínica Médica", "Hematologia", "HEMATOLOGIA 02", "Anemias Hemolíticas", 3],
  ["Clínica Médica", "Hematologia", "HEMATOLOGIA 02", "Anemias Microcíticas", 3],
  ["Clínica Médica", "Hematologia", "HEMATOLOGIA 02", "Anemias Macrocíticas", 3],
  ["Clínica Médica", "Hematologia", "HEMATOLOGIA 02", "Anemias Associadas a Condições Não Hematológicas", 3],

  // Semana 25 (7)
  ["Clínica Médica", "Nefrologia", "NEFROLOGIA 02", "Distúrbios do Sódio - Disnatremias", 3],
  ["Clínica Médica", "Nefrologia", "NEFROLOGIA 02", "Distúrbios Ácido-Básicos", 3],
  ["Clínica Médica", "Nefrologia", "NEFROLOGIA 02", "Análise da Gasometria Arterial", 3],
  ["Cirurgia", "Especialidades Cirúrgicas", "ESPECIALIDADES CIRÚRGICAS", "Cirurgia Vascular", 3],
  ["Cirurgia", "Especialidades Cirúrgicas", "ESPECIALIDADES CIRÚRGICAS", "Cirurgia Plástica", 3],
  ["Cirurgia", "Especialidades Cirúrgicas", "ESPECIALIDADES CIRÚRGICAS", "Cirurgia de Cabeça e Pescoço", 3],
  ["Cirurgia", "Especialidades Cirúrgicas", "ESPECIALIDADES CIRÚRGICAS", "Urologia", 3],
];

export const CATALOGO_SUBTEMAS: readonly SubtemaCatalogo[] = RAW_SUBTEMAS.map(
  ([grande_area, especialidade, bloco_tema, subtema, nivel_complexidade], idx) => ({
    slug: toSlug(bloco_tema, subtema),
    grande_area,
    especialidade,
    bloco_tema,
    subtema,
    nivel_complexidade,
    ordem_pedagogica: idx + 1,
  }),
);
