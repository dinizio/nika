{ config, lib, pkgs, ... }:
let
  piVersion = config.programs.pi.coding-agent.package.version;
  verifierFile = pkgs.writeText "verifiers.json" (builtins.toJSON config.harness.verifiers);
  verificationPlugin = pkgs.runCommand "verification" { } ''
    mkdir -p "$out/extensions"
    cp ${../harness/plugins/verification/package.json} "$out/package.json"
    substitute ${../harness/plugins/verification/extensions/verification.js} "$out/extensions/verification.js" \
      --replace-fail "__VERIFIERS_FILE__" "${verifierFile}"
  '';
  skillRoot = ../skills;
  skillNames = builtins.attrNames (lib.filterAttrs
    (name: type: (type == "directory" || type == "symlink") && builtins.pathExists (skillRoot + "/${name}/SKILL.md"))
    (builtins.readDir skillRoot));
in
{
  options.harness.plugins = {
    memory.enable = lib.mkEnableOption "the Nika memory plugin" // { default = true; };
    verification.enable = lib.mkEnableOption "the Nika verification plugin" // { default = true; };
    rules.enable = lib.mkEnableOption "the mandatory project rules plugin" // { default = true; };
    peca.enable = lib.mkEnableOption "the PECA Pi package" // { default = true; };
    ddd.enable = lib.mkEnableOption "the DDD Pi package" // { default = true; };
    subagents.enable = lib.mkEnableOption "the Nika subagents plugin" // { default = true; };
  };

  options.harness.verifiers = lib.mkOption {
    default = { };
    description = "Named, explicitly trusted verifier commands with fixed arguments.";
    type = lib.types.attrsOf (lib.types.submodule {
      options = {
        command = lib.mkOption { type = lib.types.str; description = "Absolute executable path in the Nix store."; };
        args = lib.mkOption { type = lib.types.listOf lib.types.str; default = [ ]; };
        timeout = lib.mkOption { type = lib.types.ints.between 1 120; default = 30; };
      };
    });
  };

  config = {
    assertions = lib.mapAttrsToList (name: verifier: {
      assertion = builtins.match "[a-zA-Z0-9_-]+" name != null && lib.hasPrefix "/nix/store/" verifier.command;
      message = "Nika verifier names must be alphanumeric (plus _ or -), and commands must use /nix/store/ paths.";
    }) config.harness.verifiers;

    programs.pi.coding-agent = {
      enable = true;
      package = pkgs.callPackage ../packages/pi { };
      settings = {
        defaultThinkingLevel = "medium";
        enableSkillCommands = true;
        npmCommand = [ "bun" ];
        extensions = [ "-builtin:mcp" ];
        packages = [
          "npm:@earendil-works/pi-coding-agent@${piVersion}"
          "npm:pi-web-access@0.49.0"
          "npm:pi-mcp-adapter@7.0.1"
          "npm:@narumitw/pi-lsp@0.49.14"
        ]
        ++ lib.optionals config.harness.plugins.memory.enable [ "${../harness/plugins/memory}" ]
        ++ lib.optionals config.harness.plugins.verification.enable [ "${verificationPlugin}" ]
        ++ lib.optionals config.harness.plugins.rules.enable [ "${../harness/plugins/rules}" ]
        ++ lib.optionals config.harness.plugins.peca.enable [ "${../harness/plugins/peca}" ]
        ++ lib.optionals config.harness.plugins.ddd.enable [ "${../harness/plugins/ddd}" ]
        ++ lib.optionals config.harness.plugins.subagents.enable [ "${../harness/plugins/subagents}" ];
      };
    };

    home.file = lib.genAttrs (map (name: ".pi/agent/skills/${name}") skillNames)
      (path: { source = skillRoot + "/${builtins.baseNameOf path}"; });
  };
}
