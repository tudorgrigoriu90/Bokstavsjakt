/** Metro bundles audio files as numeric asset ids (BJ-333). */
declare module '*.wav' {
  const asset: number;
  export default asset;
}
