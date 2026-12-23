declare const process: { env: Record<string, string | undefined> };

declare module "qrcode-generator" {
  type QRCode = {
    addData(data: string, mode?: string): void;
    make(): void;
    getModuleCount(): number;
    isDark(row: number, col: number): boolean;
  };
  const qrcode: (typeNumber: number, errorCorrectionLevel: "L" | "M" | "Q" | "H") => QRCode;
  export default qrcode;
}
