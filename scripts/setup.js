import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
if (existsSync(".env")) {
  console.log("Existing .env preserved.");
  process.exit(0);
}
let source = readFileSync(".env.example", "utf8").replace(
  "BETTER_AUTH_SECRET=",
  "BETTER_AUTH_SECRET=" + randomBytes(36).toString("hex"),
);
for (const role of ["ADMIN", "OPERATOR", "CUSTOMER"]) {
  source = source
    .replace(
      role + "_EMAIL=",
      role + "_EMAIL=" + role.toLowerCase() + "@greenloop.example",
    )
    .replace(
      role + "_PASSWORD=",
      role + "_PASSWORD=" + randomBytes(18).toString("base64url"),
    );
}
writeFileSync(".env", source, { flag: "wx", mode: 0o600 });
console.log(
  "Created .env with three separate demo logins. Open it locally to view credentials.",
);
