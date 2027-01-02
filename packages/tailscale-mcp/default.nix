{ lib, buildNpmPackage, nodejs, makeWrapper }:

buildNpmPackage {
  pname = "nika-tailscale-mcp";
  version = "2.2.0";
  src = ./.;
  npmDepsHash = "sha256-h1DjXLCmJsxc68TcQLG254q/G8YnYbNAH5chfXtPV9M=";
  dontNpmBuild = true;
  nativeBuildInputs = [ makeWrapper ];

  installPhase = ''
    runHook preInstall
    mkdir -p $out/lib/tailscale-mcp $out/bin
    cp -r node_modules $out/lib/tailscale-mcp/
    makeWrapper ${nodejs}/bin/node $out/bin/tailscale-mcp-server \
      --add-flags "$out/lib/tailscale-mcp/node_modules/@hexsleeves/tailscale-mcp-server/dist/index.js"
    runHook postInstall
  '';

  meta = {
    description = "Tailscale MCP server";
    license = lib.licenses.mit;
    mainProgram = "tailscale-mcp-server";
  };
}
