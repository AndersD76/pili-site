import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";

interface AcessoPortalProps {
  nome: string;
  email: string;
  senha: string;
  urlLogin: string;
}

/**
 * Acesso ao portal do cliente: e-mail de login e senha provisória. O portal
 * exige uma senha nova no primeiro acesso.
 */
export function AcessoPortalEmail({ nome, email, senha, urlLogin }: AcessoPortalProps) {
  return (
    <Html>
      <Head />
      <Preview>Seu acesso ao portal do cliente PILI</Preview>
      <Body style={body}>
        <Container style={container}>
          <Heading style={heading}>Seu acesso ao portal do cliente</Heading>
          <Text style={text}>Olá, {nome}.</Text>
          <Text style={text}>
            No portal do cliente PILI você acompanha seus equipamentos, baixa
            os documentos, vê o plano de preventiva, o histórico de
            atendimentos e os avisos, e abre chamados de manutenção.
          </Text>

          <Section style={caixa}>
            <Text style={rotulo}>E-mail de acesso</Text>
            <Text style={valor}>{email}</Text>
            <Text style={rotulo}>Senha provisória</Text>
            <Text style={senhaStyle}>{senha}</Text>
          </Section>

          <Text style={text}>
            Entre em{" "}
            <Link href={urlLogin} style={link}>
              {urlLogin}
            </Link>
            . No primeiro acesso o portal pede que você crie uma senha nova.
          </Text>

          <Hr style={hr} />
          <Text style={footer}>
            Se você não esperava este e-mail, responda avisando e
            desconsidere a senha.
            <br />
            Equipe PILI Industrial
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const body = {
  backgroundColor: "#F5F5F5",
  fontFamily: "system-ui, -apple-system, sans-serif",
};

const container = {
  margin: "40px auto",
  padding: "32px",
  maxWidth: "560px",
  backgroundColor: "#FFFFFF",
};

const heading = {
  fontSize: "24px",
  fontWeight: "700" as const,
  color: "#0A0A0A",
  margin: "0 0 24px",
};

const text = {
  fontSize: "16px",
  lineHeight: "24px",
  color: "#3D3D3D",
  margin: "0 0 16px",
};

const caixa = {
  backgroundColor: "#F5F5F5",
  padding: "16px 20px",
  margin: "8px 0 24px",
};

const rotulo = {
  fontSize: "12px",
  textTransform: "uppercase" as const,
  letterSpacing: "0.05em",
  color: "#6B6B6B",
  margin: "0",
};

const valor = {
  fontSize: "16px",
  color: "#0A0A0A",
  margin: "2px 0 12px",
};

const senhaStyle = {
  fontSize: "20px",
  fontFamily: "ui-monospace, Menlo, Consolas, monospace",
  letterSpacing: "0.1em",
  color: "#0A0A0A",
  margin: "2px 0 0",
};

const link = {
  color: "#0A0A0A",
  textDecoration: "underline",
};

const hr = {
  borderColor: "#D4D4D4",
  margin: "24px 0",
};

const footer = {
  fontSize: "14px",
  lineHeight: "20px",
  color: "#6B6B6B",
  margin: "0",
};
