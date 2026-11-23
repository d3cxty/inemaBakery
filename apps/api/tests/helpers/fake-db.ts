type Row = Record<string, unknown>;

export type FakeWrite = { table: unknown; values: Row | Row[] };

function thenable(rows: Row[]) {
  return {
    then: (resolve: (value: Row[]) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(rows).then(resolve, reject),
    catch: (reject: (reason: unknown) => unknown) => Promise.resolve(rows).catch(reject),
    finally: (callback: () => void) => Promise.resolve(rows).finally(callback)
  };
}

export function fakeDb(options: {
  select?: (table: unknown, call: number) => Row[];
  insert?: (write: FakeWrite) => void;
  update?: (write: FakeWrite) => void;
  remove?: (table: unknown) => void;
}) {
  const calls = new Map<unknown, number>();
  let id = 100;
  const nextRows = (values: Row | Row[]) => (Array.isArray(values) ? values : [values]).map((row) => ({ id: id++, ...row }));

  const selectChain = (table: unknown) => {
    const chain = {
      from: (next: unknown) => selectChain(next),
      where: () => chain,
      for: () => chain,
      limit: () => chain,
      orderBy: () => chain,
      groupBy: () => chain,
      then: (resolve: (value: Row[]) => unknown, reject?: (reason: unknown) => unknown) => {
        const call = calls.get(table) ?? 0;
        calls.set(table, call + 1);
        return Promise.resolve(options.select?.(table, call) ?? []).then(resolve, reject);
      },
      catch: (reject: (reason: unknown) => unknown) => chain.then((rows) => rows, reject),
      finally: (callback: () => void) => chain.then((rows) => rows).finally(callback)
    };
    return chain;
  };

  const db = {
    transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
    select: () => selectChain(undefined),
    insert: (table: unknown) => ({
      values: (values: Row | Row[]) => {
        const write = { table, values };
        options.insert?.(write);
        const rows = nextRows(values);
        const result = {
          returning: async () => rows,
          onConflictDoUpdate: () => result,
          then: (resolve: (value: Row[]) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(rows).then(resolve, reject),
          catch: (reject: (reason: unknown) => unknown) => Promise.resolve(rows).catch(reject),
          finally: (callback: () => void) => Promise.resolve(rows).finally(callback)
        };
        return result;
      }
    }),
    update: (table: unknown) => ({
      set: (values: Row) => ({
        where: () => {
          options.update?.({ table, values });
          const rows = nextRows(values);
          return {
            returning: async () => rows,
            then: (resolve: (value: Row[]) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(rows).then(resolve, reject),
            catch: (reject: (reason: unknown) => unknown) => Promise.resolve(rows).catch(reject),
            finally: (callback: () => void) => Promise.resolve(rows).finally(callback)
          };
        }
      })
    }),
    delete: (table: unknown) => ({
      where: () => {
        options.remove?.(table);
        return thenable([]);
      }
    })
  };
  return db as never;
}
