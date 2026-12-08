declare module 'open-location-code' {
  export class OpenLocationCode {
    encode(latitude: number, longitude: number, codeLength?: number): string;
    decode(code: string): {
      latitudeLo: number;
      longitudeLo: number;
      latitudeHi: number;
      longitudeHi: number;
      latitudeCenter: number;
      longitudeCenter: number;
      codeLength: number;
    };
    isValid(code: string): boolean;
    isFull(code: string): boolean;
    isShort(code: string): boolean;
    shorten(code: string, latitude: number, longitude: number): string;
    recoverNearest(shortCode: string, referenceLatitude: number, referenceLongitude: number): string;
  }
  export default { OpenLocationCode };
}

declare module 'ngeohash' {
  const ngeohash: {
    encode(latitude: number, longitude: number, precision?: number): string;
    decode(hashstring: string): { latitude: number; longitude: number; error: { latitude: number; longitude: number } };
    decode_bbox(hashstring: string): [number, number, number, number];
    neighbors(hashstring: string): string[];
  };
  export default ngeohash;
}
