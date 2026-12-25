# Unir gastos e carteira exige confiança

O mercado brasileiro se divide entre apps de gastos (Mobills, Organizze, Minhas Economias) e apps de carteira (Kinvo, Gorila, Real Valor, Investidor10, Status Invest). **O Pierre, da CloudWalk, é o que mais se aproxima de unir os dois.** Não encontramos app brasileiro que declare gerar um só relatório com extrato, carteira e perfil de investidor, mas essa é uma lacuna provável, não comprovada. As reclamações localizadas apontam para problemas mais básicos: sincronização que falha, saldo errado, histórico perdido e suporte lento. O novo app deve, portanto, acertar primeiro a importação por arquivo, a conferência de saldo e a exportação, e só depois investir no relatório de perfil. "Indicar opções" é o ponto regulatório crítico: falar só de classes de ativos não afasta as regras da CVM quando a orientação é profissional, independente e individualizada. Na segurança, recomendamos cifrar os dados no navegador, com chave de recuperação. **Limite desta pesquisa:** quase tudo sobre concorrentes, regulação e mercado vem de trechos de busca, porque as páginas estavam bloqueadas. Foram lidos diretamente o código do app de referência, documentos da OWASP (referência aberta em segurança de software), projetos de código aberto e avisos de vulnerabilidade. Consulta em 25/12/2026.

## O mercado separa gastos de carteira, e o Pierre encurta a distância

| App | Foco | Entrada de dados | Preço encontrado |
|---|---|---|---|
| Mobills | Gastos, cartões, metas | Open Finance, SMS, QR Code, Excel e OFX ([blog Mobills](https://www.mobills.com.br/blog/aplicativos/apps-de-controle-financeiro/)) | Plano Manual a R$ 35/mês ou R$ 199,90/ano ([Mobills](https://www.mobills.com.br/pricing/)); outras fontes divergem |
| Organizze | Gastos, contas, cartões | Open Finance ([App Store](https://apps.apple.com/BR/app/id677699286)) | Conectado a R$ 45/mês, data incerta ([Serasa](https://www.serasa.com.br/ajuda/outros-servicos/parceria-organizze-serasa-premium)) |
| Minhas Economias | Controle manual | Não confirmada | Grátis, com compras no app ([App Store](https://apps.apple.com/BR/app/id520869873)) |
| Pierre | Assistente de IA para gastos e carteira | Open Finance; upload não confirmado | Gratuito com plano pago ([Let's Money](https://www.letsmoney.com.br/noticias/cloudwalk-pierre-ia-multiagente-financas-pessoais/)); valor em reais não encontrado |
| Kinvo (BTG) | Consolidação de carteira | B3, Open Finance e manual | Grátis até 10 ativos ([Renova Invest](https://renovainvest.com.br/?p=19889)) |
| Investidor10 | Análise de ativos, carteira, IR | B3 ([Investidor10](https://investidor10.com.br/conteudo/investidor10-o-que-e-a-plataforma-como-funciona-e-quais-recursos-oferece-aos-investidores-120727/)) | Plano Pro; valor não encontrado |
| Status Invest (Suno) | Análise de ativos, carteira | Não confirmada | R$ 29,90, ou R$ 299,90 no anual ([App Store](https://apps.apple.com/BR/app/id6444870587)) |

O Gorila mantém foco em empresas e tem uma IA que critica a carteira, sem menção a gastos nos trechos vistos ([InfoMoney](https://www.infomoney.com.br/advisor/essa-ia-le-sua-carteira-e-aponta-falhas-como-warren-buffett-faria/)). O Real Valor foi comprado pela Empiricus em 2020, e sua situação em 2026 não foi confirmada.

**Consolidar a carteira, sozinho, já não diferencia.** O App B3 reúne gratuitamente renda fixa e variável de várias instituições ([B3](https://borainvestir.b3.com.br/objetivos-financeiros/organizar-as-contas/conheca-o-app-b3-plataforma-que-consolida-todos-os-seus-investimentos-em-um-so-lugar/)). O espaço está no cruzamento entre gastos e carteira, e ali o Pierre já oferece agentes para gastos diários, projeções e rebalanceamento ([Finsiders](https://finsidersbrasil.com.br/?p=363654)). Não verificamos se ele aplica questionário de perfil, nem se Nubank, PicPay, BTG ou XP já combinam esses dados. O produto não deve ser anunciado como inédito.

**As queixas recaem sobre a confiança no dado.** Há relatos de cartão que parou de sincronizar no Mobills ([Reclame Aqui](https://www.reclameaqui.com.br/mobills-educacao-financeira/problemas-de-sincronizacao-e-funcionalidades-apos-ativacao-do-open-finance-na-conta-premium-mobills_ZUZD-DDnkifO6ofj/)), de saldo divergente no mesmo app ([Reclame Aqui](https://www.reclameaqui.com.br/mobills-educacao-financeira/divergencia-de-saldo-no-aplicativo-mobills-e-falhas-no-suporte_8ec0Z9Jb38txg9Me/)) e de histórico desde 2014 reduzido a 2026 no Kinvo ([Reclame Aqui](https://www.reclameaqui.com.br/kinvo/problemas-com-integracoes-e-historico-de-investimentos-na-kinvo-solicitacao-de-estorno_7DCjctLaP6Oz7WBj/)). São relatos individuais e não medem frequência. O risco de continuidade também é real: o GuiaBolso, comprado pelo PicPay, teve o fim anunciado para novembro de 2022 ([Finsiders](https://finsidersbrasil.com.br/2022/10/27/guiabolso-comprado-pelo-picpay-sera-encerrado-em-novembro/)).

## O app de referência acerta no fluxo e falha na proteção

O [pi-financas/app](https://github.com/pi-financas/app) (index.html, v4.0) teve o código lido diretamente pelo coordenador da pesquisa. Vale manter cinco pontos: **regras de categorização que aprendem com a correção, eliminação de duplicatas, revisão antes de importar, reserva de emergência e projeção de cenários**. A proteção, porém, não atende ao que o novo app promete.

| Ponto encontrado | Consequência | Decisão para o novo app |
|---|---|---|
| Extrato e carteira sem cifra no localStorage; só o backup em nuvem é cifrado (AES-GCM) | Quem acessa o navegador lê tudo; a OWASP desaconselha guardar dado sensível ali ([OWASP](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/HTML5_Security_Cheat_Sheet.md)) | Cifrar também a cópia local |
| Frase-senha em texto claro no sessionStorage | Um script malicioso na página pode capturá-la | Manter a chave só em memória e bloquear por inatividade |
| PBKDF2-SHA256 com 100.000 iterações | Um sexto das **600.000** indicadas pela OWASP ([OWASP](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Password_Storage_Cheat_Sheet.md)) | Adotar o mínimo atual, com parâmetros versionados |
| Login é uma aba opcional de sincronização | Não controla o acesso aos dados | Login obrigatório antes de qualquer tela |
| xlsx 0.18.5 e pdf.js 3.11.174 vindos de CDN (servidor externo) | Versões com falhas de severidade alta conhecidas | Atualizar e servir do próprio domínio |

As falhas pesam porque o app lê arquivos trazidos pelo usuário. A do pdf.js permite que um PDF malicioso execute código no domínio do site e foi corrigida na versão 4.2.67 ([GHSA-wgrm-67xf-hhpq](https://github.com/advisories/GHSA-wgrm-67xf-hhpq)). As duas do xlsx foram corrigidas até a 0.20.2, **distribuída só pelo CDN do fornecedor, não pelo npm** ([GHSA-4r6h-8v6p-xvw6](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6); [GHSA-5pgg-2g8v-p4x9](https://github.com/advisories/GHSA-5pgg-2g8v-p4x9)). A conclusão se baseia nas versões; não testamos a exploração no app.

## Oito melhorias, com a confiabilidade do dado em primeiro lugar

A ordem é julgamento nosso: nenhuma fonte mede impacto ou disposição a pagar. "Força" indica o quanto a evidência sustenta a melhoria, e nenhuma queixa individual recebeu nota máxima.

| # | Melhoria | Evidência | Força | Fase |
|---|---|---|---|---|
| 1 | Upload de arquivo como via principal, sem exigir Open Finance | Só 37,1% autorizaram o compartilhamento, dado de dez/2025 ([Contábeis](https://contabeis.com.br/noticias/75235/open-finance-no-brasil-adocao-lenta-apesar-dos-beneficios)); queixa de imposição no Kinvo ([Reclame Aqui](https://www.reclameaqui.com.br/kinvo/alteracao-unilateral-de-servico-e-exigencia-de-open-finance_vTeIU1KCJiO0-wzu/)) | Média-alta | 1 |
| 2 | Conferência após importar: saldo calculado x saldo do extrato, com duplicatas sinalizadas | Relatos de saldo divergente; bancos repetem identificadores ([ofx-br](https://github.com/hadagalberto/ofx-br)) | Média-alta | 1 |
| 3 | Criptografia por usuário, com chave de recuperação | Prática documentada no Actual Budget ([documentação](https://github.com/actualbudget/actual/blob/master/packages/docs/docs/getting-started/sync.md)) | Alta na técnica; demanda não medida | 1 |
| 4 | Centros de custo com regras editáveis que aprendem | Firefly III aplica regras a cada importação ([Beancount.io](https://beancount.io/blog/2026/07/26/firefly-iii-vs-actual-budget-self-hosted-open-source-budgeting-guide)); app de referência | Média | 1 |
| 5 | Relatório único: gastos, reserva, perfil declarado e risco da carteira | Ausência de equivalente nos trechos vistos | Média | 1 |
| 6 | Exportação completa e histórico preservado | Queixa no Kinvo; fim do GuiaBolso | Média-alta | 1, versão simples |
| 7 | Renda fixa privada com edição manual e data de emissão | CDBs que não sincronizam no Kinvo ([Reclame Aqui](https://www.reclameaqui.com.br/kinvo/conexao-kinvo-btg-nao-funciona-a-meses_YfzhOuibPm2wR1Ok/)); mudança de IR em 2027 | Média | 1, versão simples |
| 8 | Open Finance por agregador | Um único relato cita cerca de R$ 2,5 mil/mês na Pluggy e R$ 6 mil/mês na Belvo ([TabNews](https://www.tabnews.com.br/GuilhermeVieira/6f50d790-5644-460e-89dc-f3093a511d88)) | Baixa | Futuro, após cotação |

Os centros de custo funcionam como na empresa: cada lançamento recebe uma conta (alimentação, moradia, transporte, saúde, lazer, educação, investimentos) e o que não casar com nenhuma regra vai para "a classificar". Erro de categorização não apareceu como queixa documentada, e nenhum app divulga taxa de acerto. Convém medir a nossa desde o início.

## A CVM limita a indicação, mesmo por classe de ativo

A Resolução CVM 19 define consultoria como orientação **profissional, independente e individualizada**, e inclui classes de ativos no conceito ([Resolução CVM 19](https://conteudo.cvm.gov.br/export/sites/cvm/legislacao/resolucoes/anexos/001/resol019consolid.pdf)). A atividade exige autorização prévia ([CVM](https://www.gov.br/cvm/pt-br/assuntos/regulados/consultas-por-participante/consultores-de-valores-mobiliarios)), e algoritmos seguem as mesmas obrigações. Relatórios gerenciais de rentabilidade, composição e enquadramento ficam de fora ([tradução oficial](https://www.gov.br/cvm/en/foreign-investors/regulation-files/resol019Traduo_v.SDM22032023.pdf)). Avisos de isenção, sozinhos, não descaracterizam a atividade ([CVM](https://www.gov.br/cvm/pt-br/assuntos/noticias/2020/area-tecnica-da-cvm-esclarece-duvidas-sobre-atuacao-de-influenciadores-que-recomendam-investimentos-dddc1973876d4cc78c734b8ceeaaa740)).

| Saída do app | Risco (interpretação nossa) | Decisão |
|---|---|---|
| Composição, concentração e rentabilidade da carteira | Baixo | Incluir |
| Perfil calculado e texto educativo igual para todos | Baixo a médio | Incluir |
| Carteira de referência publicada por terceiro para o perfil, com fonte e data | Médio | Incluir; validar com advogado antes de abrir ao público |
| "Mova 20% para ações", calculado sobre a carteira do usuário | Alto | Não fazer |
| "Compre o ativo X" ou ranking de ativos | Muito alto | Não fazer |

O pedido de "opções alinhadas ao perfil" vira, então, **"classes para estudar" e "carteiras de referência publicadas para este perfil"**, sem tickers sugeridos nem links comissionados. Uso pessoal e sem remuneração enfraquece o critério "profissional". Oferta ao público com indicação individualizada pede registro ou parceria com consultor autorizado. Não achamos manifestação da CVM sobre um app que apenas exiba alocação por perfil: essa zona é incerta.

Para calcular o perfil, a Resolução CVM 30 exige avaliar objetivos, situação financeira e conhecimento ([Resolução CVM 30](https://conteudo.cvm.gov.br/export/sites/cvm/legislacao/resolucoes/anexos/001/resol030consolid.pdf)). A ANBIMA usa escala de risco de 0,5 a 5, com tetos de **1,5 (conservador), 3 (moderado) e 5 (arrojado)** ([ANBIMA](https://www.anbima.com.br/data/files/4D/75/2B/CE/BCEA591036202959B82BA2A8/4.%20Regras%20e%20Procedimentos_Codigo%20de%20Distribuicao_v_12_03_2025.pdf)). Propomos cerca de nove perguntas, com pesos 40/30/30, e travas: necessidade próxima do dinheiro limita a conservador; falta de reserva limita a moderado. Pesos, cortes e travas são escolha de projeto, não norma. O relatório deve mostrar separadamente o perfil declarado e o risco observado da carteira.

As referências publicadas divergem muito. Para o conservador, a parcela pós-fixada é de **35% na Genial** ([dez/2026](https://analisa.genialinvestimentos.com.br/macro-strategy/alocacao/Alocacao-Sugerida--Dezembro-de-2026)), **67% no Santander** ([mai/2026](https://cms.santander.com.br/sites/WPS/documentos/arq-recomendacao-mensal-de-investimentos-2026/26-05-18_163726_recomendacao-mensal-de-investimentos-maio.pdf)) e **71,5% no C6** ([documento aparentemente de dez/2025](https://cms-assets-p.c6bank.com.br/uploads/estrategia-assessoria-nivel-1.pdf)). O app deve mostrar faixas, nunca "a" alocação certa. A composição completa do perfil arrojado não foi recuperada.

### Parâmetros de mercado e impostos em 25/12/2026

| Item | Valor | Referência |
|---|---|---|
| Selic | **13,75% a.a.** | Copom de 09/12/2026 ([Suno](https://www.suno.com.br/noticias/copom-mantem-selic-dezembro-2026/)); próxima reunião em 26 e 27/01/2027 ([Economic News Brasil](https://economicnewsbrasil.com.br/2026/12/09/taxa-selic-dezembro-2026/)) |
| IPCA em 12 meses | **4,82%** | Até nov/2026 ([Jovem Pan](https://jovempan.com.br/economia/ipca-sobe-036-em-novembro-e-acumula-alta-de-482-em-12-meses/)) |
| FGC | R$ 250 mil por CPF e instituição; teto de R$ 1 milhão a cada 4 anos | Mantido em 2026 ([B3](https://borainvestir.b3.com.br/colunistas/professor-mira/o-que-muda-no-fgc-a-partir-de-2026-e-como-isso-afeta-seus-investimentos/)) |
| IR de CDB e Tesouro | 22,5% até 180 dias; 20% de 181 a 360; 17,5% de 361 a 720; 15% acima de 720 | Guia 2026 ([Valor Final](https://valorfinal.com.br/guia/imposto-de-renda-sobre-investimentos)) |
| LCI, LCA, CRI, CRA e LIG | Emissão até 31/12/2026: isentos. **A partir de 01/01/2027: 5% na fonte** | Lei 15.588/2026 ([BB Investalk](https://investalk.bb.com.br/noticias/economia/lcis-lcas-cris-cras-e-ligs-pagam-ir-a-partir-de-2027-veja-os-detalhes)) |
| Ações | 15% sobre o ganho; isento com vendas de até R$ 20 mil/mês; day trade 20% | Guia 2026 ([Valor Final](https://valorfinal.com.br/guia/imposto-de-renda-sobre-investimentos)) |
| Dividendos | 10% na fonte acima de R$ 50 mil/mês da mesma empresa | Lei 15.270/2025 ([Senado](https://legis.senado.leg.br/norma/41758136/publicacao/41762089)) |
| MP 1.303/2025 | Sem eficácia desde 08/10/2025; não usar suas alíquotas | [Congresso Nacional](https://www.congressonacional.leg.br/materias/medidas-provisorias/-/mpv/169059/pdf) |

A Selic atual sobre a inflação passada dá juro real próximo de **8,5% a.a.**, antes do IR (cálculo nosso). Taxas e regras fiscais devem ficar em uma tabela com início de vigência, fonte e data de consulta, visíveis na tela. **A data de emissão passa a ser campo necessário para LCI, LCA e similares**; sem ela, o app mostra "tributação a confirmar".

A reserva de emergência deve aparecer antes de qualquer alocação. A faixa mais citada para CLT é de 3 a 6 meses de gastos ([Investidor10](https://investidor10.com.br/noticias/sou-clt-quanto-preciso-guardar-na-reserva-de-emergencia-em-2027-124515/)); para autônomos, de 6 a 12 ([Freela sem Crise](https://freelasemcrise.com.br/guias/reserva-de-emergencia-autonomo)). São fontes comerciais; não achamos referência oficial. Sugerimos 6 meses como padrão editável.

## OFX primeiro e chave do usuário no navegador

**Extrato bancário.** O OFX, arquivo padronizado de movimentação, é o formato mais comum e deve ser a via principal. Em seguida vêm o CSV de Nubank e Inter e um CSV genérico com mapeamento manual de colunas. O PDF entra só como experimental, sempre com revisão. Os defeitos conhecidos exigem um leitor tolerante: o BB pode trazer linhas de saldo como se fossem transações ([ofx-br SPEC](https://github.com/hadagalberto/ofx-br/blob/main/SPEC.md)), e o CSV do cartão Nubank registra compra com sinal positivo ([safe-to-spend](https://github.com/carolinaporto/safe-to-spend/pull/14)). A duplicata deve ser detectada por conta, identificador, valor e data em conjunto, pois **o identificador sozinho não basta** ([ofx-br](https://github.com/hadagalberto/ofx-br)). Esses detalhes vêm de projetos da comunidade, não dos bancos.

**Carteira.** A planilha Posição da Área do Investidor da B3 basta para calcular a alocação. Ela traz uma aba por classe e não informa data de referência ([allmywallet](https://github.com/rafaelfqueiroz/allmywallet/issues/108)); o app precisa pedir essa data. Também não traz preço médio nem taxa contratada da renda fixa. Cripto, exterior e ativos fora da B3 entram por planilha-modelo ou cadastro manual.

**Criptografia.** Recomendamos cifrar no navegador, de modo que o servidor guarde apenas dados ilegíveis. Uma chave aleatória por usuário cifra os dados com AES-256-GCM; outra, derivada da senha, protege a primeira. Trocar a senha não obriga a recifrar tudo. O Actual Budget usa AES-256-GCM no navegador ([código](https://github.com/actualbudget/actual/blob/master/packages/loot-core/src/server/encryption/encryption-internals.ts)), e a OWASP recomenda esse modo ([OWASP](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Cryptographic_Storage_Cheat_Sheet.md)). **O custo é real: perder a senha e a chave de recuperação significa perder os dados.** Relatórios e categorização também precisam rodar no navegador. Se a prioridade for redefinir a senha por e-mail, a alternativa é cifrar no servidor, aceitando que uma invasão dele possa expor os dados.

**Login.** O servidor deve guardar a credencial com Argon2id (mínimo de 19 MiB de memória e 2 iterações, segundo a [OWASP](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Password_Storage_Cheat_Sheet.md)). Sem segundo fator, a senha deve ter ao menos 15 caracteres ([OWASP](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Authentication_Cheat_Sheet.md)). Completam o conjunto sessão em cookie protegido, limite de tentativas e bloqueio de scripts externos. Se a primeira versão for só local, sem servidor, o "login" é na prática o desbloqueio de um cofre, e a tela deve dizer isso.

**LGPD.** O dado financeiro não consta da lista de dados sensíveis, segundo fonte setorial, mas pesa na gravidade de um incidente ([Serpro](https://www.serpro.gov.br/menu/noticias/noticias-2025/incidentes-seguranca-dados-pessoais)). O prazo de comunicação à ANPD e aos titulares é de **3 dias úteis** ([Resolução 15/2024](https://www.normasbrasil.com.br/norma/resolucao-15-2024_458235.html)). O prazo em dobro para pequeno porte depende de enquadramento; planeje com 3. O app precisa de consentimento registrado, exportação, exclusão de conta e canal de contato.

## Pontos em aberto antes de lançar

| Pendência | Por que importa | Como fechar |
|---|---|---|
| Enquadramento na CVM da tela de "opções" | Define se o app pode ser público | Parecer de advogado de mercado de capitais |
| Perfil no Pierre e nos apps de bancos | Sustenta ou derruba a lacuna | Teste direto dos apps |
| Arquivos reais dos bancos e da B3 | Nenhum foi inspecionado; para o C6 não há fonte | Amostras anonimizadas por banco |
| Notas de risco da ANBIMA por produto | Só recuperamos títulos bancários | Ler a tabela oficial; até lá, rotular "estimativa interna" |
| Lei 15.588/2026: renovação automática e FII | A lei não trata expressamente da renovação ([Seu Dinheiro](https://seudinheiro.com/2026/renda-fixa/ir-em-lci-e-lca-vira-lei-e-quem-tem-renovacao-automatica-no-banco-pode-cair-na-regra-sem-perceber-rmjk)); fontes divergem sobre FII | Texto oficial e contador |
| JCP: 17,5% ou 15% | Fontes divergem, sem confirmação oficial | Texto oficial; até lá, não calcular |
| Textos da LGPD e das resoluções da ANPD | Não foram abertos | Revisão jurídica |
| Versão atual do SheetJS | Site do fornecedor bloqueado | Conferir na implementação |

## Conclusão

A vantagem mais defensável não é ter mais telas, e sim um relatório que o usuário consiga conferir: de onde veio cada número, se o saldo fecha e por que o perfil deu aquele resultado. É a lógica de uma ordem de produção rastreável, aplicada ao dinheiro da pessoa. Os concorrentes podem copiar o relatório. Conquistar confiança depois de errar o saldo é mais difícil.

Há também uma tensão a decidir cedo. Cifra no navegador e Open Finance por agregador puxam em direções opostas, porque o agregador faz os dados passarem por servidores de terceiros. Começar por arquivo resolve o conflito, reduz custo e permite testar a demanda em uso pessoal ou piloto fechado. A abertura ao público deve esperar a resposta jurídica sobre a CVM.
