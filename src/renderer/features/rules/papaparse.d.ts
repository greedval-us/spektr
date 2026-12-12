// Only the string-input CSV parser is used by the rule import worker.
declare module 'papaparse' {
  const Papa: {
    parse(source: string, config: { delimiter: string }): { data: string[][]; errors: unknown[] };
  };
  export default Papa;
}
