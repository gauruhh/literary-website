/**
 * Stands where the database would be in the public tests (ci.yml), which have none on purpose: it
 * answers every question at once with an error. With nothing there, Supabase's client asked four
 * times and gave up after 7 seconds, on every listing page and every five minutes on all others.
 * One test could then never finish in time, and others only sometimes did (2026-12-30).
 */
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? 54321);
createServer((request, response) => {
  request.resume();
  response.writeHead(500, { "content-type": "application/json" });
  response.end('{"message":"No database in this test run"}');
}).listen(port, "127.0.0.1", () => console.log(`no database: errors on port ${port}`));
