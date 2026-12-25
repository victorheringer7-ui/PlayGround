# Prumo

Controle financeiro e de investimentos: importa extrato e carteira, separa os gastos por centro de custo, calcula o perfil do investidor e gera um relatório imprimível. "Prumo" é um nome provisório.

Não usa bibliotecas externas nem etapa de compilação.

## Usar pelo navegador

Endereço, depois de ativar o GitHub Pages: **https://victorheringer7-ui.github.io/PlayGround/**

Para ativar (uma vez só): no repositório, abra **Settings > Pages**, escolha **Deploy from a branch**, selecione o branch que contém a pasta `prumo` e a pasta **/ (root)**, e clique em **Save**. Não é preciso instalar nada.

Enquanto a nuvem não for ativada, cada conta existe só no navegador em que foi criada.

Para desenvolver no computador, sirva a pasta com qualquer servidor estático, como `npm start`. Abrir o `index.html` com dois cliques não funciona.

## Instalar no celular

No Chrome do Android, abra o endereço do app, toque no menu (⋮) e em **Adicionar à tela inicial** ou **Instalar app**. O Prumo abre em tela cheia e funciona sem internet com a última versão baixada.

## Ativar contas na nuvem

1. Crie um projeto em https://supabase.com.
2. No **SQL Editor**, execute `supabase/schema.sql`.
3. Em **Authentication > URL Configuration**, informe `https://victorheringer7-ui.github.io/PlayGround/prumo/`.
4. Copie a URL do projeto e a chave pública (`anon`/publishable) para `js/config.js`. Nunca use a chave `service_role`.

Antes de cadastrar outras pessoas, teste com duas contas: criar, sair, entrar em outro aparelho, redefinir a senha e excluir.

## Arquivos aceitos

| Dado | Formato |
|---|---|
| Extrato e fatura | OFX (1.x e 2.x); CSV de Nubank e Inter; outros CSV com indicação das colunas |
| Carteira | XLSX de Posição da B3; planilha modelo (`exemplos/carteira-modelo.csv`); cadastro manual |

PDF ainda não é aceito. Os layouts vieram de documentação e projetos públicos; **nenhum arquivo real de banco ou da B3 foi testado**. Tudo em `exemplos/` é fictício.

## Segurança

- Uma chave aleatória por conta cifra os dados com AES-256-GCM no aparelho. A senha (PBKDF2-SHA256, 600 mil iterações) e a chave de recuperação protegem essa chave.
- O servidor recebe o conteúdo cifrado, o e-mail e uma chave de autenticação derivada. A senha não é enviada.
- Chave e dados abertos ficam só na memória. O app tranca após 10 minutos sem uso.
- Quem perder a senha **e** a chave de recuperação perde os dados.
- A cópia de segurança (Segurança e dados > Baixar cópia cifrada) sai cifrada com a senha da conta. O app lembra de fazer a cópia a cada 30 dias no modo local e a cada 90 com a nuvem.
- Uma alteração que não foi gravada impede o trancamento automático: o app tenta gravar de novo e avisa.
- Limite: quem conseguir alterar os arquivos publicados do app pode capturar senhas. Proteja a conta do GitHub com verificação em duas etapas.

## Manutenção

Taxas, regras de imposto, carteiras publicadas e notas de risco ficam em `js/profile.js`, com fonte e data. Não são atualizadas sozinhas; revise pelo menos a cada trimestre.

## Limites

O relatório é educacional e não é registrado na CVM. Antes de abrir o app ao público, consulte um advogado sobre as Resoluções CVM 19 e 20 e a LGPD.

## Testes

```
npm test                               # leitores, cálculos, perfil e criptografia
node tests/e2e.cjs                     # percurso completo no navegador (exige Playwright)
```
