/*
 * CONFIGURAÇÃO CENTRAL DO FUNIL (Ateliê Trama · BR-005).
 * Edite só este arquivo para plugar o checkout Cakto, o Pixel e a VSL.
 *
 * Este arquivo é público (vai para o navegador). NUNCA coloque aqui token de CAPI,
 * chave de API da Cakto ou qualquer segredo.
 */
window.FUNNEL_CONFIG = {
  // true = revisão local: avisos discretos nos botões sem link e controle de preview na LP com VSL.
  // Mudar para false na publicação.
  previewMode: false,

  brand: {
    name: 'Ateliê Trama',
    supportEmail: 'info.lvpcompany.markdig@gmail.com'
  },

  product: {
    id: 'BR-005', // uso interno (content_ids); nunca é exibido nas páginas
    name: 'Formação Design de Moda — Ateliê Trama',
    price: 147.00,
    currency: 'BRL'
  },

  // Checkout do produto principal.
  checkout: {
    checkoutUrl: 'https://pay.cakto.com.br/8uzo6by_1538630'
  },

  // Referência: os order bumps são cadastrados DENTRO do checkout Cakto.
  orderBumps: [
    { id: 'OB1', name: 'Pack de Croquis e Moldes Base', price: 27.00, checkoutUrl: 'https://pay.cakto.com.br/344do3c_1538646' },
    { id: 'OB2', name: 'Kit Ficha Técnica Industrial e Precificação', price: 37.00, checkoutUrl: 'https://pay.cakto.com.br/3b3scnj_1538650' },
    { id: 'OB3', name: 'Guia da Primeira Marca Própria', price: 47.00, checkoutUrl: 'https://pay.cakto.com.br/3daadg2_1538653' }
  ],

  // acceptUrl: link de aceite 1-clique da Cakto.
  // acceptHtml: alternativa, com o código oficial da Cakto. Substitui o botão da página.
  upsell: {
    name: 'Coleção Lucrativa e Portfólio Profissional',
    price: 67.00,
    offerId: '',
    checkoutUrl: 'https://pay.cakto.com.br/3e2x36s_1538656',
    acceptUrl: '',
    acceptHtml: '',
    declineUrl: 'downsell.html'
  },
  downsell: {
    name: 'Guia Essencial de Portfólio de Moda',
    price: 37.00,
    offerId: '',
    checkoutUrl: 'https://pay.cakto.com.br/32ncb3t',
    acceptUrl: '',
    acceptHtml: '',
    declineUrl: 'obrigado.html'
  },

  thankYou: { url: 'obrigado.html' },

  tracking: {
    pixelId: '1799163021141093',   // Meta Pixel ID (só números). Vazio = nenhuma requisição externa
    debug: false,  // ou use ?debug=1 na URL

    // Parâmetros lidos na URL de retorno da Cakto, em ordem de prioridade.
    // Confirmar os nomes reais em uma compra de teste.
    purchaseParamNames: ['order_id', 'transaction_id', 'id'],
    purchaseValueParamNames: ['value', 'amount'],
    purchaseValueInCents: false,

    // event_id do Purchase = prefixo + ID da transação. Precisa ser IGUAL ao da CAPI.
    purchaseEventIdPrefix: 'purchase_',
    // true = não dispara Purchase quando a URL não traz ID (mais seguro contra visitas diretas).
    requireTransactionId: false,
    // false = desliga o Purchase do navegador.
    browserPurchase: true,

    // A API de Conversões (CAPI) roda no SERVIDOR ou no webhook, onde fica o token.
    // Aqui só entra o endereço de um endpoint próprio que receba os eventos. NUNCA o token.
    capi: { enabled: false, endpoint: '' }
  },

  vsl: {
    embedUrl: '',   // URL de iframe de player externo (opcional)
    embedHtml: '',  // OU código de incorporação completo; tem prioridade sobre embedUrl
    // 0 = CTA visível desde o início. Maior que 0 = CTA liberado quando o VÍDEO chegar nesse segundo.
    ctaDelaySeconds: 0,
    // Sugestão da copy (02:05, início da oferta). Para ativar, copie o valor para ctaDelaySeconds.
    ctaDelayAtVideoTime: 125
  },

  utm: {
    params: [
      'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id',
      'src', 'sck', 'xcod', 'fbclid', 'gclid', 'ttclid', 'ab_variant'
    ],
    persist: true
  }
};
