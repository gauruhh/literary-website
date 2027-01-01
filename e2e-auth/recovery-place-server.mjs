// The stand-in for the private place outside (tests/support/b2.ts), started by playwright.auth.config.ts.
// A second port, one higher, takes the tests' own words: /down, /up and /notes (how many notes and lists have arrived).
import { createServer } from "node:http";
import { Place } from "../tests/support/b2.ts";

const port = Number(process.env.PLACE_PORT);
const place = new Place();
await place.listen(port);
createServer((request, response) => {
  if (request.url === "/down") place.down = true;
  if (request.url === "/up") place.down = false;
  response.setHeader("content-type", "application/json");
  response.end(
    JSON.stringify({
      notes: place.names("note-").length,
      lists: place.names("list-").length,
    }),
  );
}).listen(port + 1, "127.0.0.1");
