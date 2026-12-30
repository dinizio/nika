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
    in
    {
      packages.${system} = {
        default = piPackage;
        pi-coding-agent = piPackage;
      };

      homeManagerModules.default = { ... }: {
        imports = [ pi.homeModules.default ./modules/home.nix ];
      };

      apps.${system}.update-pi = {
        type = "app";
        program = toString (pkgs.writeShellScript "nika-update-pi" ''
          if [ ! -f packages/pi/default.nix ] || [ ! -f packages/pi/update-pi-coding-agent.sh ]; then
            echo "Run this command from the Nika repository root." >&2
            exit 1
          fi
          exec ${pkgs.bash}/bin/bash packages/pi/update-pi-coding-agent.sh "$@"
        '');
      };
    };
}
