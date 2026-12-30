{
  description = "Nika: a personal, Nix-managed Pi coding harness";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    pi.url = "github:lukasl-dev/pi.nix";
  };

  outputs = { nixpkgs, pi, ... }:
    let
      system = "x86_64-linux";
      pkgs = import nixpkgs { inherit system; };
      piPackage = pkgs.callPackage ./packages/pi { };
      homeModule = import ./modules/home.nix;
      emptyHome = pkgs.lib.evalModules {
        modules = [
          homeModule
          ({ lib, ... }: {
            options = {
              harness.plugins = lib.mkOption { type = lib.types.attrsOf (lib.types.submodule { options.enable = lib.mkOption { type = lib.types.bool; default = true; }; }); default = { }; };
              harness.extraPackages = lib.mkOption { type = lib.types.listOf lib.types.package; default = [ ]; };
              harness.settings = lib.mkOption { type = lib.types.attrsOf lib.types.anything; default = { }; };
              harness.verifiers = lib.mkOption { type = lib.types.attrsOf lib.types.anything; default = { }; };
              programs.pi = lib.mkOption { type = lib.types.attrs; default = { }; };
              home.file = lib.mkOption { type = lib.types.attrs; default = { }; };
              assertions = lib.mkOption { type = lib.types.list; default = [ ]; };
            };
          })
        ];
      };
      skillFiles = builtins.filter (name: builtins.match ".*/skills/.*" name != null) (builtins.attrNames emptyHome.config.home.file);
    in
    {
      packages.${system} = {
        default = piPackage;
        pi-coding-agent = piPackage;
      };

      checks.${system}.skills-live-in-agents-directory = pkgs.runCommand "skills-live-in-agents-directory"
        { listing = pkgs.writeText "skill-files.txt" (pkgs.lib.concatStringsSep "\n" skillFiles); } ''
        if [ ! -s "$listing" ]; then
          echo "no skill files were installed" >&2
          exit 1
        fi
        while IFS= read -r file; do
          case "$file" in
            .agents/skills/*) ;;
            *) echo "unexpected skill location: $file" >&2; exit 1 ;;
          esac
        done < "$listing"
        touch "$out"
      '';

      homeManagerModules.default = { ... }: {
        imports = [ pi.homeModules.default ./modules/home.nix ];
      };

      apps.${system}.update-pi = {
        type = "app";
        program = toString (pkgs.writeShellScript "update-pi" ''
          if [ ! -f packages/pi/default.nix ] || [ ! -f packages/pi/update-pi-coding-agent.sh ]; then
            echo "Run this command from the Nika repository root." >&2
            exit 1
          fi
          exec ${pkgs.bash}/bin/bash packages/pi/update-pi-coding-agent.sh "$@"
        '');
      };
    };
}
