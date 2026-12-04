export type Fabric =
  | "Modal"
  | "Cotton"
  | "Chiffon"
  | "Heavy Chiffon"
  | "Satin"
  | "Jersey"
  | "Satin Silk"
  | "Cotton Voile"
  | "Crepe";
export type Cut = "Bawal" | "Shawl" | "Instant";
export type Pattern = "Plain" | "Printed";

export interface Hijab {
  id: string;
  brand: string;
  name: string;
  price_myr: number;
  fabric: Fabric;
  cut: Cut;
  pattern: Pattern;
  hex_color: string;
  image_url: string;
  redirect_url: string;
  /** Direct product page URL for imported custom-brand items. */
  buy_url?: string;
  isCustomBrand?: boolean;
}
