import 'dotenv/config';
import sqlDefault from 'mssql';

/*
 * DB_DRIVER=odbc (mặc định): Windows Authentication, dùng được với LocalDB.
 * DB_DRIVER=tcp: SQL Server thường, đăng nhập bằng DB_USER / DB_PASSWORD.
 */
const driver = process.env.DB_DRIVER ?? 'odbc';
const database = process.env.DB_NAME ?? 'TuyenSinhQS';

export const sql: typeof sqlDefault =
  driver === 'odbc' ? ((await import('mssql/msnodesqlv8.js')).default as typeof sqlDefault) : sqlDefault;

const config =
  driver === 'odbc'
    ? ({
        connectionString:
          process.env.DB_CONNECTION_STRING ??
          `Driver={ODBC Driver 17 for SQL Server};Server=${process.env.DB_SERVER ?? '(localdb)\\MSSQLLocalDB'};Database=${database};Trusted_Connection=yes;`,
      } as unknown as sqlDefault.config)
    : {
        server: process.env.DB_SERVER ?? 'localhost',
        port: Number(process.env.DB_PORT ?? 1433),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database,
        options: { encrypt: true, trustServerCertificate: process.env.DB_TRUST_CERT === '1' },
      };

let pool: Promise<sqlDefault.ConnectionPool> | null = null;

export function getPool() {
  if (!pool) {
    pool = new sql.ConnectionPool(config).connect().catch((err) => {
      pool = null;
      throw err;
    });
  }
  return pool;
}

type Params = Record<string, unknown>;

function bind(request: sqlDefault.Request, params: Params) {
  for (const [name, value] of Object.entries(params)) {
    if (typeof value === 'boolean') request.input(name, sql.Bit, value);
    else if (typeof value === 'number') {
      request.input(name, Number.isInteger(value) ? sql.Int : sql.Decimal(5, 2), value);
    } else request.input(name, sql.NVarChar(4000), value ?? null);
  }
  return request;
}

export async function query<T = Record<string, unknown>>(text: string, params: Params = {}): Promise<T[]> {
  const result = await bind((await getPool()).request(), params).query(text);
  return (result.recordset ?? []) as T[];
}

/** Gọi thủ tục; trả về tập kết quả đầu tiên. */
export async function exec<T = Record<string, unknown>>(
  procedure: string,
  params: Params = {},
  transaction?: sqlDefault.Transaction
): Promise<T[]> {
  const request = transaction ? new sql.Request(transaction) : (await getPool()).request();
  const result = await bind(request, params).execute(procedure);
  return (result.recordset ?? []) as T[];
}
