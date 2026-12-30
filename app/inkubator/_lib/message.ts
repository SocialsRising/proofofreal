/** The plain message a wallet signs to prove it belongs to the applicant. Signing is free and moves nothing. */
export const walletMessage = (handle: string, wallet: string, issued: string) =>
  `Inkubator Card application\n\nX account: @${handle.toLowerCase()}\nWallet: ${wallet.toLowerCase()}\nTime: ${issued}\n\nThis proves the wallet is yours. It is free, sends no transaction and gives no access to your funds.`;
export const MESSAGE_MINUTES = 30;
