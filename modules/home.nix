{ config, lib, pkgs, ... }:
let
  piVersion = config.programs.pi.coding-agent.package.version;
  verifierFile = pkgs.writeText "nika-verifiers.json" (builtins.toJSON config.nika.verifiers);
  verifierExtension = pkgs.writeText "nika-verification.js" (builtins.replaceStrings
    [ "__NIKA_VERIFIERS_FILE__" ] [ (toString verifierFile) ]
    (builtins.readFile ../harness/verification/verification.js));
  skillRoot = ../skills;
  skillNames = builtins.attrNames (lib.filterAttrs
    (name: type: (type == "directory" || type == "symlink") && builtins.pathExists (skillRoot + "/${name}/SKILL.md"))
    (builtins.readDir skillRoot));
in
{
  options.nika.plugins = {
    peca.enable = lib.mkEnableOption "the PECA Pi package" // { default = true; };
    ddd.enable = lib.mkEnableOption "the DDD Pi package" // { default = true; };
    subagents.enable = lib.mkEnableOption "the Nika subagents plugin" // { default = true; };
  };

  options.nika.verifiers = lib.mkOption {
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
    }) config.nika.verifiers;

    programs.pi.coding-agent = {
      enable = true;
      package = pkgs.callPackage ../packages/pi { };
      settings = {
        defaultThinkingLevel = "medium";
        enableSkillCommands = true;
        npmCommand = [ "bun" ];
        extensions = [ "-builtin:mcp" "${verifierExtension}" ];
        packages = [
          "${../harness/memory}"
          "npm:@earendil-works/pi-coding-agent@${piVersion}"
          "npm:pi-web-access@0.49.0"
          "npm:pi-mcp-adapter@7.0.1"
          "npm:@narumitw/pi-lsp@0.49.14"
        ]
        ++ lib.optionals config.nika.plugins.peca.enable [ "${../harness/plugins/peca}" ]
        ++ lib.optionals config.nika.plugins.ddd.enable [ "${../harness/plugins/ddd}" ]
        ++ lib.optionals config.nika.plugins.subagents.enable [ "${../harness/plugins/subagents}" ];
      };
    };

    home.file = lib.genAttrs (map (name: ".pi/agent/skills/${name}") skillNames)
      (path: { source = skillRoot + "/${builtins.baseNameOf path}"; });
  };
}
