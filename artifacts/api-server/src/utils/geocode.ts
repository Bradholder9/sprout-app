const GEOCODIO_BASE = "https://api.geocod.io/v1.12/geocode";

export interface GeoResult {
  lat: number;
  lon: number;
  city: string;
  province: string;
  country: string;
  displayName: string;
  formattedAddress: string;
  accuracy: number;
  accuracyType: string;
}

export async function cityToCoords(
  city: string,
  provinceOrState: string,
  country: string,
): Promise<GeoResult> {
  const apiKey = process.env.Geocodio_api;
  if (!apiKey) throw new Error("Geocodio_api secret not found in environment");

  const countryCode = country === "Canada" ? "CA" : "US";
  const query = `${city.trim()}, ${provinceOrState.trim()}, ${country}`;

  const url = new URL(GEOCODIO_BASE);
  url.searchParams.set("q", query);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("country", countryCode);
  url.searchParams.set("limit", "1");

  const response = await fetch(url.toString());
  if (!response.ok) throw new Error(`Geocodio request failed: ${response.status}`);

  const data = (await response.json()) as {
    results?: Array<{
      formatted_address: string;
      location: { lat: number; lng: number };
      accuracy: number;
      accuracy_type: string;
      address_components: {
        city?: string;
        state?: string;
        country?: string;
      };
    }>;
    error?: string;
  };

  if (!data.results || data.results.length === 0) throw new Error("LOCATION_NOT_FOUND");

  const result = data.results[0];
  const comps = result.address_components;

  return {
    lat: result.location.lat,
    lon: result.location.lng,
    city: comps.city ?? city,
    province: comps.state ?? provinceOrState,
    country,
    displayName: `${comps.city ?? city}, ${comps.state ?? provinceOrState}`,
    formattedAddress: result.formatted_address,
    accuracy: result.accuracy,
    accuracyType: result.accuracy_type,
  };
}

export const CANADIAN_PROVINCES = [
  { code: "AB", name: "Alberta" },
  { code: "BC", name: "British Columbia" },
  { code: "MB", name: "Manitoba" },
  { code: "NB", name: "New Brunswick" },
  { code: "NL", name: "Newfoundland and Labrador" },
  { code: "NS", name: "Nova Scotia" },
  { code: "NT", name: "Northwest Territories" },
  { code: "NU", name: "Nunavut" },
  { code: "ON", name: "Ontario" },
  { code: "PE", name: "Prince Edward Island" },
  { code: "QC", name: "Quebec" },
  { code: "SK", name: "Saskatchewan" },
  { code: "YT", name: "Yukon" },
];

export const US_STATES = [
  { code: "AL", name: "Alabama" },
  { code: "AK", name: "Alaska" },
  { code: "AZ", name: "Arizona" },
  { code: "AR", name: "Arkansas" },
  { code: "CA", name: "California" },
  { code: "CO", name: "Colorado" },
  { code: "CT", name: "Connecticut" },
  { code: "DE", name: "Delaware" },
  { code: "FL", name: "Florida" },
  { code: "GA", name: "Georgia" },
  { code: "HI", name: "Hawaii" },
  { code: "ID", name: "Idaho" },
  { code: "IL", name: "Illinois" },
  { code: "IN", name: "Indiana" },
  { code: "IA", name: "Iowa" },
  { code: "KS", name: "Kansas" },
  { code: "KY", name: "Kentucky" },
  { code: "LA", name: "Louisiana" },
  { code: "ME", name: "Maine" },
  { code: "MD", name: "Maryland" },
  { code: "MA", name: "Massachusetts" },
  { code: "MI", name: "Michigan" },
  { code: "MN", name: "Minnesota" },
  { code: "MS", name: "Mississippi" },
  { code: "MO", name: "Missouri" },
  { code: "MT", name: "Montana" },
  { code: "NE", name: "Nebraska" },
  { code: "NV", name: "Nevada" },
  { code: "NH", name: "New Hampshire" },
  { code: "NJ", name: "New Jersey" },
  { code: "NM", name: "New Mexico" },
  { code: "NY", name: "New York" },
  { code: "NC", name: "North Carolina" },
  { code: "ND", name: "North Dakota" },
  { code: "OH", name: "Ohio" },
  { code: "OK", name: "Oklahoma" },
  { code: "OR", name: "Oregon" },
  { code: "PA", name: "Pennsylvania" },
  { code: "RI", name: "Rhode Island" },
  { code: "SC", name: "South Carolina" },
  { code: "SD", name: "South Dakota" },
  { code: "TN", name: "Tennessee" },
  { code: "TX", name: "Texas" },
  { code: "UT", name: "Utah" },
  { code: "VT", name: "Vermont" },
  { code: "VA", name: "Virginia" },
  { code: "WA", name: "Washington" },
  { code: "WV", name: "West Virginia" },
  { code: "WI", name: "Wisconsin" },
  { code: "WY", name: "Wyoming" },
];
