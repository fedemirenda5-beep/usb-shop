const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const ts = require('typescript');

const source = ts.createSourceFile(
  'ProductForm.tsx',
  readFileSync(join(__dirname, '../src/app/admin/productos/components/ProductForm.tsx'), 'utf8'),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const declarations = source.statements
  .filter(statement =>
    ts.isVariableStatement(statement) &&
    statement.declarationList.declarations.some(declaration =>
      ['parseDecimal', 'toDecimalString', 'updateCostAndPrice'].includes(declaration.name.getText(source))
    )
  )
  .map(statement => statement.getText(source))
  .join('\n');
const compiled = ts.transpileModule(declarations, {
  compilerOptions: { target: ts.ScriptTarget.ES2020 },
}).outputText;
const { updateCostAndPrice } = new Function(`${compiled}\nreturn { updateCostAndPrice };`)();

test('changing product cost recalculates sale price without changing the markup percentage', () => {
  const updated = updateCostAndPrice({ cost: '10', price: '14', margin: '40' }, '12');

  assert.equal(updated.price, '16.8');
  assert.equal(updated.margin, '40');
});
