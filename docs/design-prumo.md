# Prumo: decisões de projeto

- **Objetivo:** mostrar para onde vai o dinheiro e se a carteira combina com o perfil, em um app limpo, com menus separados.
- **Abordagens:** (A) nuvem com cifra no aparelho, escolhida; (B) só no navegador, incluída como modo local; (C) cifra no servidor, descartada porque uma invasão exporia os dados.
- **Fora do escopo agora:** PDF, Open Finance, cotações automáticas e indicação de ativos específicos.
- **Menu:** Acompanhar (Visão geral, Relatório), Dinheiro (Lançamentos, Importar arquivos, Centros de custo), Investimentos (Carteira, Perfil do investidor), Conta (Segurança e dados).
- **Escolhas do desenvolvedor, a confirmar:** nome "Prumo"; pesos do perfil 40/30/30; notas de risco por classe; bloqueio em 10 minutos; senha mínima de 12 caracteres (a OWASP considera fraca abaixo de 15 sem segundo fator).
