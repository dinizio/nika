{ config, lib, pkgs, ... }:
let
  pluginRoot = ../harness/plugins;
  pluginNames = builtins.attrNames (lib.filterAttrs
    (name: type: type == "directory" && builtins.pathExists (pluginRoot + "/${name}/package.json"))
    (builtins.readDir pluginRoot));
  skillRoot = ../skills;
  skillNames = builtins.attrNames (lib.filterAttrs
    (name: type: (type == "directory" || type == "symlink") && builtins.pathExists (skillRoot + "/${name}/SKILL.md"))
    (builtins.readDir skillRoot));
in
{
  options.harness.plugins = lib.genAttrs pluginNames (name: {
    enable = lib.mkEnableOption "the ${name} Pi package" // { default = true; };
  });

  options.harness.extraPackages = lib.mkOption {
    default = [ ];
    description = "Additional local or pinned Pi package paths/specs to load with the harness.";
    type = lib.types.listOf lib.types.str;
  };

  options.harness.settings = lib.mkOption {
    default = { };
    description = "Declarative per-plugin settings written to ~/.config/harness/plugins.json. Currently consumed by the subagents plugin.";
    type = lib.types.attrsOf lib.types.anything;
  };

  options.harness.verifiers = lib.mkOption {
    default = { };
    description = "Named, explicitly trusted verifier commands with fixed arguments.";
    type = lib.types.attrsOf (lib.types.submodule {
      options = {
        command = lib.mkOption { type = lib.types.str; description = "Absolute executable path in the Nix store."; };
        args = lib.mkOption { type = lib.types.listOf lib.types.str; default = [ ]; };
        timeout = lib.mkOption { type = lib.types.ints.between 1 120; default = 30; };
        parallel = lib.mkOption {
          type = lib.types.bool;
          default = false;
          description = "Run this verifier concurrently with other parallel verifiers of the same suite. Enable only when the command is safe to run at the same time as the others.";
        };
      };
    });
  };

  config = {
    home.packages = [ (pkgs.callPackage ../packages/tailscale-mcp { }) ];

    assertions = lib.mapAttrsToList (name: verifier: {
      assertion = builtins.match "[a-zA-Z0-9_-]+" name != null && lib.hasPrefix "/nix/store/" verifier.command;
      message = "Verifier names must be alphanumeric (plus _ or -), and commands must use /nix/store/ paths.";
    }) config.harness.verifiers;

    programs.pi.coding-agent = {
      enable = true;
      package = pkgs.callPackage ../packages/pi { };
      settings = {
        defaultThinkingLevel = "medium";
        enableSkillCommands = true;
        extensions = [ "+builtin:mcp" ];
        npmCommand = [ "${pkgs.bun}/bin/bun" ];
        packages = [ "npm:pi-web-access@0.48.0" ]
          ++ lib.concatLists (map
            (name: lib.optional config.harness.plugins.${name}.enable "${pluginRoot}/${name}")
            pluginNames)
          ++ config.harness.extraPackages;
      };
    };

    # Global skills live in ~/.agents/skills so that Pi and any other client
    # that follows the Agent Skills specification discover the same files.
    home.file = lib.genAttrs (map (name: ".agents/skills/${name}") skillNames)
      (path: { source = skillRoot + "/${builtins.baseNameOf path}"; })
      // {
        ".config/harness/plugins.json".source = pkgs.writeText "harness-plugins.json" (builtins.toJSON config.harness.settings);
        ".config/harness/verifiers.json".source = pkgs.writeText "harness-verifiers.json" (builtins.toJSON config.harness.verifiers);
      };
  };
}
