import { expect, test } from 'vitest';
import swaggerDocument from '../src/docs/swagger';

test('OpenAPI references resolve and every documented path parameter is declared', () => {
   const document = JSON.parse(JSON.stringify(swaggerDocument));
   const checkReferences = (value: unknown) => {
      if (!value || typeof value !== 'object') return;
      for (const [key, child] of Object.entries(value)) {
         if (key === '$ref') {
            expect(child).toMatch(/^#\//);
            const target = String(child)
               .slice(2)
               .split('/')
               .reduce((node, segment) => node?.[segment], document);
            expect(target, String(child)).toBeDefined();
         } else checkReferences(child);
      }
   };
   checkReferences(document);
   let operations = 0;
   for (const [path, item] of Object.entries(document.paths)) {
      const pathItem = item as Record<string, Record<string, unknown>>;
      for (const method of ['get', 'post', 'patch', 'delete']) {
         const operation = pathItem[method];
         if (!operation) continue;
         operations++;
         expect(operation.responses).toBeDefined();
         const parameters = [
            ...((pathItem.parameters ?? []) as unknown as Record<string, unknown>[]),
            ...((operation.parameters ?? []) as Record<string, unknown>[]),
         ];
         const declared = parameters.filter((parameter) => parameter.in === 'path');
         expect(declared.map((parameter) => parameter.name).sort(), `${method} ${path}`).toEqual(
            [...path.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]).sort(),
         );
         for (const parameter of declared) expect(parameter.required).toBe(true);
      }
   }
   expect(operations).toBe(37);
});
