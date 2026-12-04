// What an error's message says, for the errors' check (gen5-errors.ts). The walk follows a message
// to its texts: through templates, choices, casts and consts, and through a parameter to what the
// functions' calls hand in, also in another module of the program. It ends at a text of the source
// and at a value of a type that lists its texts. Everything else it names: a call, a property, a
// `let`, a pattern's, loop's or callback's variable, and the parameter of a method, of a function
// without a call and of one that stands anywhere but in a call.
import ts from 'typescript'

/** Every node below `node`, itself included. */
export function nodesOf(node: ts.Node): ts.Node[] {
  const found = [node]
  ts.forEachChild(node, (child) => {
    found.push(...nodesOf(child))
  })
  return found
}

/** The name a function goes by, also an arrow function's const. */
export const functionName = (node: ts.SignatureDeclaration): ts.Node | undefined =>
  ts.isVariableDeclaration(node.parent) ? node.parent.name : node.name

/** The expression that a cast, a `!` or parentheses hold. */
function innerOf(node: ts.Expression): ts.Expression | undefined {
  const wraps =
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isNonNullExpression(node)
  return wraps ? node.expression : undefined
}

/** The texts that an expression joins or picks from, or nothing for one of another kind. */
function partsOfText(node: ts.Expression): readonly ts.Expression[] | undefined {
  const inner = innerOf(node)
  if (inner) return [inner]
  if (ts.isStringLiteralLike(node)) return []
  if (ts.isTemplateExpression(node)) return node.templateSpans.map((span) => span.expression)
  if (ts.isConditionalExpression(node)) return [node.whenTrue, node.whenFalse]
  return ts.isBinaryExpression(node) ? [node.left, node.right] : undefined
}

/** Whether a type lists its texts, as `'near' | 'far'` does. */
function listsTexts(type: ts.Type): boolean {
  if (type.isUnion()) return type.types.every(listsTexts)
  return type.isStringLiteral() || (type.flags & ts.TypeFlags.Undefined) !== 0
}

/** Whether an assignment or a loop changes what `node` holds. */
function isAssigned(node: ts.Node): boolean {
  const { parent } = node
  if (ts.isForOfStatement(parent)) return parent.initializer === node
  if (ts.isStatement(parent) || ts.isSourceFile(parent)) return false
  if (ts.isBinaryExpression(parent) && parent.left === node) {
    const { kind } = parent.operatorToken
    if (kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment) return true
  }
  return isAssigned(parent)
}

const isConst = (node: ts.Declaration): node is ts.VariableDeclaration =>
  ts.isVariableDeclaration(node) &&
  ts.isIdentifier(node.name) &&
  (ts.getCombinedNodeFlags(node) & ts.NodeFlags.Const) !== 0

/** The names of a program's modules, by which the walk finds a function's calls. */
export interface ProgramNames {
  readonly checker: ts.TypeChecker
  readonly named: ReadonlyMap<string, readonly ts.Identifier[]>
}

/** The names of `files`, the modules whose calls count. */
export function programNames(
  checker: ts.TypeChecker,
  files: readonly ts.SourceFile[],
): ProgramNames {
  const named = new Map<string, ts.Identifier[]>()
  for (const node of files.flatMap(nodesOf).filter(ts.isIdentifier)) {
    const same = named.get(node.text)
    if (same) same.push(node)
    else named.set(node.text, [node])
  }
  return { checker, named }
}

/** What an identifier stands for, also behind an import or in `{ fail }`. */
function symbolOf(node: ts.Identifier, checker: ts.TypeChecker): ts.Symbol | undefined {
  const symbol = ts.isShorthandPropertyAssignment(node.parent)
    ? checker.getShorthandAssignmentValueSymbol(node.parent)
    : checker.getSymbolAtLocation(node)
  const imported = symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0
  return imported ? checker.getAliasedSymbol(symbol) : symbol
}

/** Every other place that names what `name` declares; an import or an export only hands it on. */
function usesOf(name: ts.Identifier, { checker, named }: ProgramNames): ts.Identifier[] {
  const symbol = symbolOf(name, checker)
  return (named.get(name.text) ?? []).filter(
    (use) =>
      use !== name &&
      !ts.isImportSpecifier(use.parent) &&
      !ts.isExportSpecifier(use.parent) &&
      symbolOf(use, checker) === symbol,
  )
}

/** The call that `callee` makes with its arguments one by one, or nothing. */
function callBy(callee: ts.Identifier): ts.CallExpression | undefined {
  const { parent } = callee
  const calls = ts.isCallExpression(parent) && parent.expression === callee
  return calls && !parent.arguments.some(ts.isSpreadElement) ? parent : undefined
}

/** What a function's calls hand in as `parameter`, with its default, or nothing when some of it
 * stays unseen. */
function handedIn(
  parameter: ts.ParameterDeclaration,
  names: ProgramNames,
): ts.Expression[] | undefined {
  const { parent: helper, name, initializer, dotDotDotToken } = parameter
  if (!ts.isIdentifier(name) || dotDotDotToken) return undefined
  if (usesOf(name, names).some((use) => isAssigned(use))) return undefined
  const called = functionName(helper)
  if (!called || !ts.isIdentifier(called) || ts.isMethodDeclaration(helper)) return undefined
  const calls = usesOf(called, names).map(callBy)
  if (calls.length === 0 || calls.includes(undefined)) return undefined
  const place = helper.parameters.indexOf(parameter)
  return [initializer, ...calls.map((call) => call?.arguments[place])].filter(
    (text) => text !== undefined,
  )
}

/** The expressions that give an identifier its text, or nothing when the walk cannot tell. */
function sourcesOf(used: ts.Identifier, names: ProgramNames): ts.Expression[] | undefined {
  const declaration = symbolOf(used, names.checker)?.valueDeclaration
  if (!declaration) return undefined
  if (ts.isParameter(declaration)) return handedIn(declaration, names)
  return isConst(declaration) && declaration.initializer ? [declaration.initializer] : undefined
}

/** What a message says that the walk cannot follow to a text of the source; `seen` ends a text
 * that takes in itself. */
export function unfollowed(
  message: ts.Expression,
  names: ProgramNames,
  seen = new Set<ts.Node>(),
): ts.Expression[] {
  if (seen.has(message)) return []
  seen.add(message)
  const texts = ts.isIdentifier(message) ? sourcesOf(message, names) : partsOfText(message)
  if (texts) return texts.flatMap((text) => unfollowed(text, names, seen))
  return listsTexts(names.checker.getTypeAtLocation(message)) ? [] : [message]
}
