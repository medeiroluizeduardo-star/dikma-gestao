// Dikma Gestão — baixar listas como planilha do Excel (.xlsx). A biblioteca só é carregada na hora de exportar.
// abas: [{ nome, linhas: [[cabeçalho...], [valores...]] }]
// Sai no modelo dos relatórios (ui/excel-relatorio.js: título, contrato, cores da marca, filtro). { simples: true } = planilha
// crua com o cabeçalho na linha 1 (modelo para preencher e importar de volta).
// Toda planilha (menos a simples) abre numa aba Painel: números, gráficos e resumos do assunto (contas/painel-auto.js).
export async function baixarExcel(arquivo, abas, { simples = false, painel = true } = {}) {
  if (!simples) {
    const { baixarRelatorioExcel, relDeListas } = await import('./excel-relatorio.js');
    baixarRelatorioExcel(arquivo, relDeListas(arquivo, abas, new Date(), { painel })); return;
  }
  const { baixarXlsxSimples } = await import('./excel-relatorio.js');
  baixarXlsxSimples(arquivo, abas);
}
// Data AAAA-MM-DD → DD/MM/AAAA (para a planilha)
export const dataBR = s => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : s || '');
