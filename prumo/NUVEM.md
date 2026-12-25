# Ligar a nuvem (Supabase)

Com a nuvem ligada, cada pessoa cria a própria conta, acessa os dados de qualquer aparelho e pode dividir finanças com outras pessoas em um grupo. Os dados continuam cifrados no aparelho antes de subir: o Supabase guarda só o conteúdo embaralhado, o e-mail e a data da última gravação. Cada conta enxerga somente o próprio cofre (regra de segurança do banco, chamada RLS), e nem quem administra o projeto consegue ler o conteúdo.

O código já está pronto. Faltam só os passos abaixo, que precisam ser feitos por você, porque envolvem criar a sua conta e aceitar os termos do Supabase.

## 1. Criar a conta e o projeto (uns 10 minutos)

1. Abra https://supabase.com, clique em **Start your project** e entre com a sua conta do GitHub ou um e-mail.
2. Clique em **New project**. Escolha um nome (por exemplo, `prumo`), crie uma senha forte para o banco e guarde-a (o app não usa essa senha, mas o Supabase pede).
3. Em **Region**, escolha **South America (São Paulo)**. Mantenha o plano gratuito e clique em **Create new project**. Espere uns dois minutos até o projeto ficar pronto.

## 2. Criar a tabela do cofre

1. No menu da esquerda, abra **SQL Editor** e clique em **New query**.
2. Copie todo o conteúdo do arquivo `prumo/supabase/schema.sql` deste repositório, cole na tela e clique em **Run**. Deve aparecer "Success. No rows returned". Esse arquivo cria o cofre de cada pessoa e as tabelas dos grupos compartilhados, com as regras de acesso.

## 3. Informar o endereço do app

1. Abra **Authentication > URL Configuration**.
2. Em **Site URL**, coloque o endereço onde o app está publicado, com a barra no final. Hoje é `https://victorheringer7-ui.github.io/PlayGround/prumo/`. Quando o app passar para a organização, o endereço novo será `https://prumo-financeiro.github.io/`; troque aqui também.
3. Em **Redirect URLs**, clique em **Add URL** e coloque o mesmo endereço. Salve. Se o app tiver dois endereços durante a mudança, cadastre os dois.

Esse endereço é para onde vão os links de confirmação de e-mail e de "Esqueci a senha".

## 4. Pegar os dois dados que o app precisa

Abra **Project Settings > API Keys** (ou o botão **Connect** no topo do projeto) e copie:

- **Project URL**, parecido com `https://abcdxyz.supabase.co`;
- a chave **Publishable** (começa com `sb_publishable_`). Em projetos antigos ela aparece como **anon public**.

Essas duas informações são públicas por natureza e podem ser enviadas no chat. **Nunca envie nem use a chave `secret` ou `service_role`**: ela dá acesso total ao banco.

Mande as duas para o Claude, que coloca no arquivo `prumo/js/config.js`.

## 5. Antes de trocar: leve os seus dados

Hoje o app guarda tudo só no navegador. Quando a nuvem for ligada, o app passa a usar as contas da nuvem e o cofre antigo do navegador deixa de aparecer na tela de entrada.

1. **Antes** da troca, entre no app, vá em **Segurança e dados** e toque em **Baixar cópia cifrada**.
2. Depois da troca, crie a sua conta na nuvem, vá em **Segurança e dados > Restaurar** e escolha o arquivo. Ele pede a senha que a conta antiga tinha.

## 6. Ajustes recomendados

- **Quem pode se cadastrar:** em **Authentication > Sign In / Providers**, a opção **Allow new users to sign up** deixa qualquer pessoa com o endereço criar conta. Se o app for só para pessoas convidadas, desligue depois que todos tiverem criado a conta, ou convide pelo painel em **Authentication > Users > Invite user**.
- **E-mails:** o envio de e-mails que vem de graça no Supabase tem limite baixo por hora (serve para testes). Com várias pessoas usando, configure um serviço de e-mail próprio em **Authentication > Emails > SMTP Settings**.
- **Projeto parado:** no plano gratuito, o projeto pode ser pausado depois de um período sem uso. Os dados não se perdem; basta reativar no painel.
- **Teste com duas contas** antes de convidar outras pessoas: criar, sair, entrar em outro aparelho, redefinir a senha e excluir.

## Vários usuários e finanças compartilhadas

- **Contas separadas:** cada pessoa tem conta, senha e chave de recuperação próprias, e só abre os próprios dados. Quem esquece a senha **e** perde a chave de recuperação perde os dados; ninguém consegue recuperá-los, nem o administrador.
- **Compartilhar (por exemplo, um casal):** em **Segurança e dados > Compartilhar finanças**, a pessoa toca em **Criar grupo**, dá um nome (como "Casa") e depois em **Convidar**. O app mostra um código de uso único, que vale por 7 dias. Ela envia o código por mensagem privada; a outra pessoa cria a própria conta e usa **Entrar com convite**.
- **Como fica:** no menu aparece a escolha **Finanças: Pessoal** ou o nome do grupo. O grupo tem lançamentos, carteira e relatório próprios. As finanças pessoais de cada um continuam separadas.
- **Segurança:** o grupo tem uma chave própria, guardada dentro do cofre cifrado de cada membro. O servidor guarda só o conteúdo embaralhado e um resumo do código do convite, então não consegue ler nada. O banco só deixa membros lerem e gravarem o grupo.
- **Limites:** até 10 pessoas por grupo e 20 grupos por pessoa. Quem é removido de um grupo deixa de acessar os dados novos, mas o que já viu pode ter ficado no aparelho dela.

Antes de abrir o app para pessoas de fora, consulte um advogado sobre a LGPD e as Resoluções CVM 19 e 20 (veja o README).
