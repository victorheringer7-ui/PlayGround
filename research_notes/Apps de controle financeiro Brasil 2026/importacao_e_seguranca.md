# Importação de dados e segurança para app web de finanças pessoais (Brasil, dez/2026)

**Legenda de confiança.** `[lido]` = página, código ou registro aberto diretamente. `[busca]` = só o resumo do buscador foi visto; o host estava bloqueado na sessão (gov.br, planalto, bitwarden.com, sites de bancos, NVD). `[comunidade]` = projeto de código aberto de terceiros, não documentação do banco ou da B3. Nenhum arquivo real de banco ou da B3 foi inspecionado.

## 1. Quais formatos os grandes bancos brasileiros exportam e quais são as peculiaridades?

### Takeaway
OFX é o formato mais comum e deve ser o caminho principal; CSV exige um leitor por banco. Só Nubank e Inter tiveram os três formatos (PDF, OFX, CSV) encontrados; para o C6 não achei fonte. O importador precisa tolerar tags sem fechamento, codificação errada e FITID repetido.

### Cited Findings

**Por banco**

| Banco | O que foi encontrado | Confiança |
|---|---|---|
| Nubank (conta) | PDF, OFX e CSV, enviados por e-mail — [Tecnoblog](https://tecnoblog.net/responde/como-tirar-o-extrato-da-conta-nubank-no-aplicativo/) | [busca] |
| Nubank (cartão) | Projetos leem CSV e há teste com OFX de cartão; exportação oficial da fatura não confirmada — [safe-to-spend PR 14](https://github.com/carolinaporto/safe-to-spend/pull/14), [ofx-br SPEC](https://github.com/hadagalberto/ofx-br/blob/main/SPEC.md) | [comunidade] |
| Inter | PDF, OFX e CSV pelo Super App — [blog oficial do Inter](https://blog.inter.co/super-extrato-inter) | [busca] |
| Itaú | OFX pelo internet banking — [Meu Contador Online](https://www.meucontadoronline.com.br/blog/como-exportar-o-extrato-do-itau-em-arquivo-ofx/) | [busca] |
| Bradesco | Existe guia de exportação OFX; passos não vistos — [Meu Contador Online](https://www.meucontadoronline.com.br/blog/como-exportar-o-extrato-do-bradesco-em-arquivo-ofx/) | [busca] |
| Banco do Brasil | OFX, opção "Money 2000+ (ofx)" — [vocepergunta](https://vocepergunta.com/library/artigo/read/19430-como-gerar-arquivo-ofx-no-banco-do-brasil) | [busca], fonte fraca |
| Santander | OFX, em Conta corrente > Extrato (Money); guia voltado a empresas — [Facilite](https://www.facilite.co/como-exportar-arquivo-ofx-dos-principais-bancos) | [busca] |
| Caixa | "Extrato em Arquivo" (txt, ofc, ofx), trecho truncado — origem num dos guias de OFX, p. ex. [Facilite](https://www.facilite.co/como-exportar-arquivo-ofx-dos-principais-bancos) | [busca], atribuição incerta |
| C6 | Nenhuma fonte encontrada | lacuna |

**Colunas de CSV** `[comunidade]`
- Nubank conta: `Data, Valor, Identificador, Descrição`; data dd/mm/aaaa; negativo é saída; `Identificador` serve de ID externo para deduplicar — [safe-to-spend PR 14](https://github.com/carolinaporto/safe-to-spend/pull/14) [lido]
- Nubank cartão: `date, title, amount`; data ISO (aaaa-mm-dd); **compra é positiva**, ou seja, o sinal precisa ser invertido — [mesma fonte](https://github.com/carolinaporto/safe-to-spend/pull/14) [lido]
- Inter conta: separador `;`, linhas de metadados antes do cabeçalho, valores `-1.234,56`. Inter fatura: `Data, Lançamento, Categoria, Tipo, Valor`, valores `R$ 1.234,56`, compra positiva; sinal dos pagamentos não confirmado pelo autor — [mesma fonte](https://github.com/carolinaporto/safe-to-spend/pull/14) [lido]
- Itaú: `data;lançamento;valor`, com ou sem cabeçalho; ignorar linhas SALDO. O autor diz que não testou com exportação real — [mesma fonte](https://github.com/carolinaporto/safe-to-spend/pull/14) [lido]

**Peculiaridades do OFX** `[comunidade]`
- Há OFX 1.x (SGML) e 2.x (XML). Defeitos tratados pelo ofx-br: tags sem fechamento, `&` solto, bytes NUL, arquivo truncado, arquivo em uma linha só — [ofx-br README](https://github.com/hadagalberto/ofx-br) [lido]
- Codificação: o cabeçalho pode declarar errado. Ordem de detecção: BOM, padrão UTF-16, cabeçalho OFX, prólogo XML, heurística (UTF-8 e depois windows-1252) — [ofx-br](https://github.com/hadagalberto/ofx-br) [lido/busca]
- Casos de teste que o projeto associa a bancos: Itaú sem fechamento e em 1252; Bradesco com data `[-3:BRT]`; Inter em XML 2.x; Caixa com vírgula decimal; BB com mojibake — [ofx-br SPEC](https://github.com/hadagalberto/ofx-br/blob/main/SPEC.md) [lido]
- BB pode trazer "Saldo Anterior" e "Saldo do dia" como transações sem FITID; não são movimento — [ofx-br SPEC](https://github.com/hadagalberto/ofx-br/blob/main/SPEC.md) [lido]
- FITID: o OFX do Itaú repete IDs dentro do mesmo arquivo — [safe-to-spend PR 14](https://github.com/carolinaporto/safe-to-spend/pull/14) [lido]. "The FITID alone is never enough, because banks reuse it for unrelated rows" — [ofx-br README](https://github.com/hadagalberto/ofx-br) [lido]
- Regra de deduplicação do ofx-br: entre arquivos, conta + FITID + valor + data; sem FITID, conta + data + valor + descrição. Repetição dentro do mesmo arquivo é mantida, com aviso — [ofx-br README](https://github.com/hadagalberto/ofx-br) [lido]
- O ofx-br é TypeScript, MIT, aceita `File` do navegador (`parseBlob`) e não está publicado no npm. Último commit em 15/12/2026; maturidade não avaliada — [ofx-br README](https://github.com/hadagalberto/ofx-br) [lido]
- PDF: projeto que converte PDF em OFX avisa que o leitor do Nubank não foi validado com extratos reais; a busca não identificou claramente qual dos repositórios, p. ex. [PDFtoOFXgratis](https://github.com/kaioljs-dev/PDFtoOFXgratis) [busca, atribuição incerta]

### Inferences
- Ordem sugerida: OFX, depois CSV Nubank e Inter, depois CSV genérico com mapeamento manual de colunas. PDF só como experimental, sempre com tela de revisão.
- Guardar dinheiro em centavos inteiros e mostrar prévia (total de entradas, saídas, duplicatas) antes de gravar.
- A descrição de Pix pode conter nome e CPF de terceiros; isso também é dado pessoal a cifrar.

### Gaps
- Sem documentação oficial dos layouts. Validar com arquivos reais anonimizados de cada banco antes de anunciar suporte.
- C6: formatos não encontrados. Bradesco e Caixa: passos e CSV não confirmados.

## 2. Como exportar a carteira (B3 e corretoras)?

### Takeaway
A Área do Investidor da B3 permite baixar três relatórios em Excel: Posição, Negociação e Movimentação. Posição basta para o perfil de alocação; não traz preço médio nem taxa contratada da renda fixa.

### Cited Findings
- Caminho: investidor.b3.com.br > Extratos > Movimentação (ou Negociação) > filtrar período > baixar em Excel — READMEs de projetos, p. ex. [carteira-assistente](https://github.com/fabiogoto/carteira-assistente) [busca, atribuição aproximada]
- **Posição**: uma aba por classe, cabeçalho na linha 1 — [allmywallet issue 108](https://github.com/rafaelfqueiroz/allmywallet/issues/108) [lido, comunidade]:
  - `Acoes` (sem cedilha/til): Produto, Instituição, Conta, Código de Negociação, CNPJ da Empresa, Código ISIN / Distribuição, Tipo, Escriturador, Quantidade, Quantidade Disponível, Quantidade Indisponível, Motivo, Preço de Fechamento, Valor Atualizado
  - `Fundo de Investimento`: iguais, com CNPJ do Fundo e Administrador. FIIs ficam aqui
  - `Renda Fixa`: Produto, Instituição, Emissor, Código, Indexador, Tipo de regime, Data de Emissão, Vencimento, Quantidade, Quantidade Disponível, Quantidade Indisponível, Motivo, Contraparte, e pares Preço/Valor Atualizado para MTM, CURVA e FECHAMENTO
  - `Tesouro Direto`: Produto, Instituição, Código ISIN, Indexador, Vencimento, Quantidade, Quantidade Disponível, Quantidade Indisponível, Motivo, Valor Aplicado, Valor bruto, Valor líquido, Valor Atualizado
  - Abas `BDR` e `ETF`: nomes esperados, não observados
- **Negociação**: Data do Negócio, Tipo de Movimentação, Mercado, Prazo/Vencimento, Instituição, Código de Negociação, Quantidade, Preço, Valor — [mesma issue](https://github.com/rafaelfqueiroz/allmywallet/issues/108) e testes do [carteirada](https://github.com/bsk-iT/carteirada) [lido]
- **Movimentação**: Entrada/Saída, Data, Movimentação, Produto, Instituição, Quantidade, Preço unitário, Valor da Operação — testes do [carteirada](https://github.com/bsk-iT/carteirada) [lido]
- Peculiaridades da issue: classe do ativo só pelo nome da aba; sem data de referência dentro da planilha; `-` significa sem valor; datas como texto dd/mm/aaaa; sufixo `F` em ticker fracionário (PETR4F); um ativo pode ocupar várias linhas por causa de `Conta` — [issue 108](https://github.com/rafaelfqueiroz/allmywallet/issues/108) [lido]
- Movimentação liquida ações em D+2 em relação ao pregão — [carteirada, extrato_b3.py](https://github.com/bsk-iT/carteirada/blob/main/src/extrato_b3.py) [lido]
- Outro projeto detecta o cabeçalho pelo nome das colunas nas 30 primeiras linhas, em qualquer ordem, e lê XLSX e CSV (`;`, vírgula decimal); testado só com arquivos sintéticos — [vera-api PR 145](https://github.com/revtriever-vera/vera-api/pull/145) [lido]

### Inferences
- MVP: importar Posição, somar linhas por ativo e instituição, classificar pela aba, aceitar cabeçalho por nome. Pedir ao usuário a data de referência.
- Oferecer planilha-modelo própria (CSV) e cadastro manual para cripto, exterior e outros ativos fora do arquivo.

### Gaps
- Layout não confirmado em fonte oficial da B3. Rodapé de totais: não mencionado.
- Exportações próprias de corretoras (XP, BTG, Rico etc.) não foram pesquisadas em detalhe; não supor formato comum.

## 3. Qual arquitetura de criptografia e login adotar?

### Takeaway
O desenho de referência é o envelope de chaves: uma DEK aleatória cifra os dados com AES-256-GCM e uma chave derivada da senha cifra a DEK. Em modo de conhecimento zero, o servidor não lê os dados, mas senha e chave de recuperação perdidas significam dados perdidos.

### Cited Findings

**OWASP: senha** — [Password Storage Cheat Sheet](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Password_Storage_Cheat_Sheet.md) [lido]
- Argon2id: mínimo m=19456 (19 MiB), t=2, p=1. Alternativas: 46 MiB/t=1, 12 MiB/t=3, 9 MiB/t=4, 7 MiB/t=5, todas com p=1
- scrypt, se não houver Argon2id: N=2^17, r=8, p=1. bcrypt só em legado: fator 10 ou mais e limite de 72 bytes
- PBKDF2: HMAC-SHA256 com 600.000 iterações; **HMAC-SHA512 com 220.000** (o valor 210.000, de memória do pesquisador, era o anterior)
- Pepper fica separado do banco; o hash é refeito com parâmetros novos no próximo login

**OWASP: dados e login** [lido]
- AES, idealmente 256 bits; GCM ou CCM como primeira escolha. KEK ao menos tão forte quanto a DEK; chaves separadas dos dados quando possível — [Cryptographic Storage](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Cryptographic_Storage_Cheat_Sheet.md)
- Sem MFA, senha com menos de 15 caracteres é considerada fraca; com MFA, menos de 8. O tamanho máximo deve permitir pelo menos 64. Mensagens de erro genéricas em login, recuperação e cadastro — [Authentication](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Authentication_Cheat_Sheet.md)
- Não guardar identificador de sessão nem dado sensível em localStorage; um XSS pode roubar tudo — [HTML5 Security](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/HTML5_Security_Cheat_Sheet.md)
- Upload: lista de extensões permitidas, validar o tipo sem confiar no Content-Type, limite de tamanho, bibliotecas atualizadas — [File Upload](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/File_Upload_Cheat_Sheet.md)

**Actual Budget**
- E2EE opcional, com segunda senha, que deve ser diferente da senha do servidor. Quem esquece a senha e perde a cópia local nunca recupera os dados. Os dados locais ficam sem cifra, e os tokens de sincronização bancária ficam fora da E2EE — [documentação](https://github.com/actualbudget/actual/blob/master/packages/docs/docs/getting-started/sync.md) [lido]
- Implementação: WebCrypto, AES-256-GCM, IV aleatório de 12 bytes, tag de 128 bits — [encryption-internals.ts](https://github.com/actualbudget/actual/blob/master/packages/loot-core/src/server/encryption/encryption-internals.ts) [lido]
- KDF: PBKDF2-SHA512 com 220.000 iterações (o legado usava 10.000). Os parâmetros ficam guardados junto da chave e são validados contra rebaixamento — [kdf.ts](https://github.com/actualbudget/actual/blob/master/packages/loot-core/src/server/encryption/kdf.ts) [lido]

**Bitwarden**
- Padrões no código: PBKDF2 600.000; Argon2id 32 MiB, 6 iterações, paralelismo 4. Também recusa parâmetros abaixo do mínimo no pré-login — [kdf-config.ts](https://github.com/bitwarden/clients/blob/main/libs/legacy-crypto/src/models/kdf-config.ts) [lido]. O valor de 64 MiB, citado em material mais antigo segundo a memória do pesquisador, não é o padrão atual.
- O cliente deriva uma chave mestra da senha com o e-mail/salt, calcula à parte um hash de autenticação e cifra uma `userKey` com a senha — [master-password.service.ts](https://github.com/bitwarden/clients/blob/main/libs/common/src/key-management/master-password/services/master-password.service.ts) [lido]
- A chave mestra de 256 bits é estendida a 512 bits com HKDF; nenhuma das duas é enviada aos servidores — [white paper](https://bitwarden.com/help/bitwarden-security-white-paper/) [busca]

### Inferences

| | Cifra no cliente (conhecimento zero) | Cifra no servidor |
|---|---|---|
| Vazamento do banco | Dados ilegíveis, salvo senha fraca atacada offline | Protegido só se a KEK estiver fora do banco |
| Invasão do servidor | Dados gravados protegidos; JavaScript adulterado ainda captura a senha | Atacante pode ler |
| Senha esquecida | Exige chave de recuperação, ou perda total | Redefinição normal por e-mail |
| Relatórios e categorização | No navegador | No servidor |

Desenho recomendado (proposta do pesquisador, não citação):
1. Gerar DEK aleatória de 256 bits por usuário. Cifrar com AES-256-GCM, IV novo de 96 bits a cada gravação, e ID do usuário e versão do registro como dado autenticado (AAD).
2. Derivar da senha, com salt aleatório por usuário, uma raiz; via HKDF, separar chave de autenticação e KEK. Só a chave de autenticação vai ao servidor, que a guarda com Argon2id.
3. Guardar a DEK cifrada duas vezes: pela KEK da senha e por uma chave de recuperação aleatória mostrada uma única vez. Trocar a senha só refaz o envelope.
4. Navegador: PBKDF2 está nativo na WebCrypto; Argon2id costuma pedir biblioteca WASM. Gravar algoritmo, parâmetros e versão, e impor mínimos no cliente.
5. Sessão em cookie HttpOnly, Secure, SameSite; limite de tentativas; CSP restritiva e bibliotecas servidas pelo próprio app, porque XSS anula a cifra no cliente.
6. Se o app for só local, sem servidor, "login" é na prática o desbloqueio de um cofre. Dizer isso na interface e oferecer backup cifrado.

### Gaps
- Procedimento do Bitwarden para senha mestra esquecida não foi lido em fonte oficial.
- Desempenho do Argon2id em celulares não foi medido.

## 4. O que a LGPD exige de um app pequeno? Dado financeiro é "sensível"?

### Takeaway
Dado financeiro **não** está na lista de dados sensíveis do art. 5º, II, mas é critério de gravidade em incidentes. O prazo de comunicação é de 3 dias úteis; agente de pequeno porte tem o dobro (6), desde que se enquadre, o que não é automático para um app financeiro.

### Cited Findings
- O legislador não incluiu dados financeiros entre os sensíveis — contribuição da ABRANET (posição de entidade do setor) em consulta da ANPD, [documentos da consulta](https://www.gov.br/anpd/pt-br/acesso-a-informacao/participacao-social/outras-acoes/documentos/ts_2__2021_contribuicoes_parte2.pdf) [busca, link exato incerto]. Conferir na [LGPD, art. 5º, II](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm) [não aberta]
- Incidente relevante: pode afetar significativamente direitos dos titulares **e** envolve ao menos um critério; dados financeiros e dados de autenticação estão entre eles — [Serpro](https://www.serpro.gov.br/menu/noticias/noticias-2025/incidentes-seguranca-dados-pessoais) [busca]
- Prazo: 3 dias úteis para comunicar ANPD e titulares, desde o conhecimento de que dados pessoais foram afetados — [Resolução 15/2024](https://www.normasbrasil.com.br/norma/resolucao-15-2024_458235.html), [Migalhas](https://www.migalhas.com.br/depeso/408328/implementacao-da-comunicacao-de-incidente-de-seguranca) [busca]
- Complementação em 20 dias úteis — [busca sobre a Resolução 15/2024](https://www.normasbrasil.com.br/norma/resolucao-15-2024_458235.html) [busca]
- Registro de todos os incidentes, comunicados ou não, por no mínimo 5 anos — [Mattos Filho](https://www.mattosfilho.com.br/unico/regulamento-incidente-seguranca/) [busca]
- Pequeno porte: prazo em dobro para titulares e incidentes; dispensa de encarregado, mantendo canal de contato — [Resolução 2/2022](https://www.normasbrasil.com.br/norma/resolucao-2-2022_426801.html), [Migalhas](https://www.migalhas.com.br/depeso/361722/nova-resolucao-da-anpd-regulamenta-lgpd) [busca]
- Tratamento de alto risco pode excluir do regime simplificado; critérios gerais incluem larga escala e afetar significativamente direitos fundamentais — [Migalhas](https://www.migalhas.com.br/depeso/362499/resolucao-cd-anpd-2-22-analise-baseada-em-risco-e-alcance-da-norma) [busca]. O buscador trouxe leituras divergentes ("e" ou "ou"), em parte de minutas; ler o art. 4º final.
- Direitos do titular (art. 18): confirmação, acesso, eliminação de dados tratados com consentimento, portabilidade, revogação — [ANPD](https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados-1/direito-dos-titulares) [busca]
- Declaração completa em até 15 dias; cópia eletrônica integral quando a base é consentimento ou contrato (art. 19) — [Aurum, LGPD comentada](https://www.aurum.com.br/blog/lgpd-comentada/art-17-a-22-lgpd) [busca]

### Inferences
- Funções mínimas: política de privacidade clara, consentimento registrado com versão e data (ou base contratual para o serviço essencial), exportar tudo em JSON/CSV, excluir conta com dados e backups, canal de contato, registro de incidentes.
- Planejar para 3 dias úteis, não 6. É a hipótese segura enquanto o enquadramento não for confirmado.
- Cifra no cliente pode reduzir o risco de um vazamento, mas não elimina os deveres da LGPD.
- Dado isolado de compra pode revelar saúde, religião ou sindicato (farmácia, dízimo, mensalidade). Tratar o extrato com proteção equivalente à de dado sensível.

### Gaps
- Textos oficiais da LGPD e das Resoluções 2 e 15 não foram abertos. Revisão jurídica necessária antes de lançar.

## 5. Open Finance por agregador (Pluggy, Belvo) vale como opção futura?

### Takeaway
Sim, como fase futura. Nenhum preço público do plano de dados foi encontrado; o único relato aponta milhares de reais por mês. Há rota gratuita para uso pessoal (Meu Pluggy), não para um produto com clientes.

### Cited Findings
- Belvo: página de planos mostra só "Contact Sales" — [Belvo](https://belvo.com/plans-and-pricing/) [busca]
- Relato isolado de desenvolvedor: Pluggy cerca de R$ 2,5 mil/mês e Belvo R$ 6 mil/mês; sem confirmação — [TabNews](https://www.tabnews.com.br/GuilhermeVieira/6f50d790-5644-460e-89dc-f3093a511d88) [busca; entre vários posts do mesmo autor, link exato incerto]
- Pluggy pagamentos "a partir de R$ 500/mês": é pagamento, não dados — [xpay.sh](https://www.xpay.sh/saas-pricing/pluggy-ai/) [busca, agregador]
- Teste da Pluggy: fontes divergem, [14 dias e até 20 contas](https://www.toolmage.com/pt/tool/pluggy/) ou [15 dias](https://www.positioniseverything.net/tools/pluggy/) [busca]
- Meu Pluggy é gratuito para desenvolvedores, mas as contas só podem ser conectadas enquanto o teste estiver ativo — [documentação do Actual Budget](https://github.com/actualbudget/actual/blob/master/packages/docs/docs/advanced/bank-sync/pluggyai.md) [lido]
- Conector de Open Finance regulado depende de estar habilitado no plano — [Pluggy docs](https://docs.pluggy.ai/docs/open-finance-regulated) [busca]

### Inferences
- Agregador conflita com conhecimento zero: tokens e dados passam por servidor e terceiro. O Actual Budget deixa os tokens fora da E2EE justamente nesse caso.
- Modelar já uma camada de importação com origem plugável (OFX, CSV, B3, API).

### Gaps
- Pedir cotação formal. Requisitos contratuais (CNPJ, certificações) não confirmados.

## 6. SheetJS 0.18.5 e pdf.js 3.11.174 são vulneráveis?

### Takeaway
Sim, ambas, a três falhas de severidade alta. Usar SheetJS 0.20.2 ou mais recente, **pelo CDN do fornecedor, não pelo npm**, e pdfjs-dist 4.2.67 ou mais recente.

### Cited Findings

| CVE | Pacote | Afetadas | Corrigida | CVSS | Falha |
|---|---|---|---|---|---|
| CVE-2023-30533 ([GHSA-4r6h-8v6p-xvw6](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6)) | xlsx | < 0.19.3 | 0.19.3 (só CDN) | 7,8 | Prototype pollution ao ler arquivo malicioso |
| CVE-2024-22363 ([GHSA-5pgg-2g8v-p4x9](https://github.com/advisories/GHSA-5pgg-2g8v-p4x9)) | xlsx | < 0.20.2 | 0.20.2 (só CDN) | 7,5 | ReDoS |
| CVE-2024-4367 ([GHSA-wgrm-67xf-hhpq](https://github.com/advisories/GHSA-wgrm-67xf-hhpq)) | pdfjs-dist | <= 4.1.392 | 4.2.67 | 8,8 | Executa JavaScript de PDF malicioso no domínio do site |

- Confirmado em 25/12/2026 na [API de avisos do npm](https://registry.npmjs.org/-/npm/v1/security/advisories/bulk), consultada com as duas versões exatas [lido]
- npm: `xlsx` parou em 0.18.5, de 24/03/2022 — [registro](https://registry.npmjs.org/xlsx). `pdfjs-dist` mais recente: 6.5.438, de 01/11/2026 — [registro](https://registry.npmjs.org/pdfjs-dist) [lido]
- Paliativo do pdf.js: `isEvalSupported: false` — [GHSA-wgrm-67xf-hhpq](https://github.com/advisories/GHSA-wgrm-67xf-hhpq) [lido]
- Só exportar planilhas, sem ler arquivos de terceiros, não é afetado pela CVE-2023-30533 — [GHSA-4r6h-8v6p-xvw6](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6) [lido]
- `exceljs` 4.4.0: nenhum aviso próprio nessa mesma consulta; última versão estável 4.4.0, de 19/10/2023 — [registro](https://registry.npmjs.org/exceljs) [lido]

### Inferences
- O app lê justamente arquivos do usuário, então as três falhas se aplicam. Num app com cifra no cliente, a CVE-2024-4367 é a mais grave: roda no mesmo domínio e poderia capturar chaves.
- Baixar o SheetJS do CDN oficial, fixar a versão, guardar cópia no repositório e servir do próprio domínio. `npm audit` não acusa bibliotecas coladas por `<script>`.
- Alternativa sem dependência: XLSX é um ZIP de XML, e o carteirada o lê só com a biblioteca padrão do Python. Processar em Web Worker, com limite de tamanho e de linhas.

### Gaps
- Versão atual do SheetJS não verificada (cdn.sheetjs.com bloqueado). Quem for implementar pode não conseguir baixá-lo nesta sessão.
- NVD não aberto; números de CVE conforme a tarefa, associados aos GHSA pelo título e faixas de versão.
