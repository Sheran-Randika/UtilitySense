/** Public site identity used by metadata, robots.txt, sitemap.xml and structured data. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://utility-sense.vercel.app").replace(/\/+$/, "");

export const SITE_NAME = "UtilitySense";

export const SITE_AUTHOR = { name: "Sheran Randika", url: "https://sheranrandika.vercel.app/" } as const;

export const SITE_TITLE = "UtilitySense – Find out where your electricity and water go";

export const SITE_DESCRIPTION =
  "Investigate your CEB, LECO and NWSDB bills in Sri Lanka. UtilitySense compares meter readings with your appliances and water use, shows which appliance, room and time of day used the most, and explains why a bill went up.";

export const SITE_KEYWORDS = [
  "electricity bill calculator Sri Lanka",
  "CEB bill calculator",
  "LECO bill",
  "NWSDB water bill",
  "PUCSL tariff",
  "electricity consumption tracker",
  "water usage tracker",
  "appliance energy calculator",
  "why is my electricity bill high",
  "home energy audit",
];
