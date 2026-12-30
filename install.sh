#!/usr/bin/env bash
#
# Dotfiles installer for macOS (Homebrew) and Arch-based systems (CachyOS, Arch).
#
#   ./install.sh          interactive
#   ./install.sh --yes    answer "yes" to every prompt

# Set strict error handling
set -euo pipefail

DOTFILES_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DOTFILES_DIR"

ASSUME_YES=0
[[ "${1:-}" == "--yes" || "${1:-}" == "-y" ]] && ASSUME_YES=1

# Text formatting
BOLD='\033[1m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Helper functions for pretty printing
print_header() {
    echo -e "\n${BOLD}$1${NC}"
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}! $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

# Check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Ask a yes/no question (default: no). Honours --yes.
confirm() {
    if [[ "$ASSUME_YES" == 1 ]]; then
        echo -e "$1 [y/N] y"
        return 0
    fi
    echo -e "$1 [y/N] "
    local response
    read -r response
    [[ "$response" =~ ^[Yy]$ ]]
}

# Print the package names in a list file (skips blank lines and comments)
read_package_list() {
    sed -e 's/#.*//' -e 's/[[:space:]]*$//' -e '/^$/d' "$1"
}

is_macos() {
    [[ "$OSTYPE" == "darwin"* ]]
}

is_arch() {
    command_exists pacman
}

# ---------------------------------------------------------------------------
# macOS
# ---------------------------------------------------------------------------

# Install Homebrew if not present (macOS only)
install_homebrew() {
    if ! command_exists brew; then
        print_header "Installing Homebrew..."
        /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
        print_success "Homebrew installed successfully!"
    fi
}

# Check for brew packages file and suggest installation
check_brew_packages() {
    local brew_packages_file=".os/macos/brew_packages.txt"
    if [[ -f "$brew_packages_file" ]]; then
        print_header "Homebrew packages"
        echo "Found brew packages file at $brew_packages_file"
        if confirm "Would you like to install the recommended packages?"; then
            while IFS= read -r package; do
                if ! brew list "$package" &>/dev/null; then
                    echo "Installing $package..."
                    brew install "$package"
                else
                    echo "$package already installed."
                fi
            done < <(read_package_list "$brew_packages_file")
            print_success "Brew packages installation complete!"
        else
            print_warning "Skipping brew packages installation."
            echo "You can install them later with: brew install \$(cat $brew_packages_file)"
        fi
    fi
}

# ---------------------------------------------------------------------------
# Arch / CachyOS
# ---------------------------------------------------------------------------

AUR_HELPER=""

find_aur_helper() {
    if command_exists paru; then
        AUR_HELPER="paru"
    elif command_exists yay; then
        AUR_HELPER="yay"
    fi
}

# CachyOS ships paru in its own repo; on plain Arch build paru-bin from the AUR.
install_aur_helper() {
    find_aur_helper
    [[ -n "$AUR_HELPER" ]] && return 0

    print_header "Installing paru (AUR helper)..."
    if pacman -Si paru &>/dev/null; then
        sudo pacman -S --needed --noconfirm paru
    else
        sudo pacman -S --needed --noconfirm base-devel git
        local build_dir
        build_dir="$(mktemp -d)"
        git clone --depth 1 https://aur.archlinux.org/paru-bin.git "$build_dir/paru-bin"
        (cd "$build_dir/paru-bin" && makepkg -si --noconfirm)
        rm -rf "$build_dir"
    fi
    find_aur_helper
    print_success "paru installed"
}

install_pacman_packages() {
    local list=".os/arch/pacman_packages.txt"
    [[ -f "$list" && -n "$(read_package_list "$list")" ]] || return 0

    print_header "Pacman packages"
    echo "Found package list at $list"
    confirm "Install packages from the official repositories?" || {
        print_warning "Skipping pacman packages."
        return 0
    }

    sudo pacman -Sy

    # pacman aborts the whole transaction on one unknown name, so filter first
    local available wanted missing
    available="$(pacman -Slq | sort -u)"
    wanted="$(read_package_list "$list" | sort -u)"
    missing="$(comm -23 <(echo "$wanted") <(echo "$available"))"
    if [[ -n "$missing" ]]; then
        print_warning "Not in the enabled repos, skipping: $(echo "$missing" | tr '\n' ' ')"
    fi

    local packages
    mapfile -t packages < <(comm -12 <(echo "$wanted") <(echo "$available"))
    sudo pacman -S --needed --noconfirm "${packages[@]}"
    print_success "Pacman packages installed"
}

install_aur_packages() {
    local list=".os/arch/aur_packages.txt"
    [[ -f "$list" && -n "$(read_package_list "$list")" ]] || return 0

    print_header "AUR packages"
    echo "Found package list at $list"
    confirm "Install AUR packages (builds from source, review PKGBUILDs if unsure)?" || {
        print_warning "Skipping AUR packages."
        return 0
    }

    install_aur_helper
    local failed=()
    while IFS= read -r package; do
        "$AUR_HELPER" -S --needed --noconfirm "$package" || failed+=("$package")
    done < <(read_package_list "$list")

    if ((${#failed[@]})); then
        print_warning "AUR packages that failed to install: ${failed[*]}"
    else
        print_success "AUR packages installed"
    fi
}

install_uv_tools() {
    local list=".os/arch/uv_tools.txt"
    [[ -f "$list" ]] || return 0
    command_exists uv || {
        print_warning "uv not installed, skipping $list"
        return 0
    }

    print_header "uv tools"
    confirm "Install Python CLI tools with uv ($(read_package_list "$list" | tr '\n' ' '))?" || return 0
    while IFS= read -r tool; do
        uv tool install "$tool" || print_warning "uv tool install $tool failed"
    done < <(read_package_list "$list")
}

# ---------------------------------------------------------------------------
# Common
# ---------------------------------------------------------------------------

# Install stow if not present
install_stow() {
    if ! command_exists stow; then
        print_header "Installing GNU Stow..."
        if is_macos; then
            brew install stow
        elif is_arch; then
            sudo pacman -S --needed --noconfirm stow
        elif command_exists apt-get; then
            sudo apt-get update && sudo apt-get install -y stow
        elif command_exists dnf; then
            sudo dnf install -y stow
        else
            print_error "Could not install stow. Please install it manually."
            exit 1
        fi
        print_success "GNU Stow installed successfully!"
    fi
}

# oh-my-zsh, powerlevel10k and the custom plugins referenced in .zshrc
install_zsh_plugins() {
    print_header "oh-my-zsh, theme, plugins and tpm"

    local zsh_dir="$HOME/.oh-my-zsh"
    local custom="$zsh_dir/custom"

    # Plain clone instead of the upstream installer: the installer writes its own ~/.zshrc
    if [[ ! -d "$zsh_dir" ]]; then
        git clone --depth 1 https://github.com/ohmyzsh/ohmyzsh.git "$zsh_dir"
        print_success "oh-my-zsh installed"
    else
        print_warning "oh-my-zsh already installed, skipping..."
    fi

    local repos=(
        "themes/powerlevel10k https://github.com/romkatv/powerlevel10k.git"
        "plugins/zsh-autosuggestions https://github.com/zsh-users/zsh-autosuggestions.git"
        "plugins/zsh-syntax-highlighting https://github.com/zsh-users/zsh-syntax-highlighting.git"
        "plugins/fzf-tab https://github.com/Aloxaf/fzf-tab.git"
        "plugins/alias-tips https://github.com/djui/alias-tips.git"
        "plugins/warhol https://github.com/unixorn/warhol.plugin.zsh.git"
    )
    local entry dest url
    for entry in "${repos[@]}"; do
        dest="$custom/${entry%% *}"
        url="${entry#* }"
        if [[ ! -d "$dest" ]]; then
            git clone --depth 1 "$url" "$dest"
            print_success "Installed ${entry%% *}"
        fi
    done
    # tmux plugin manager; tmux.conf runs ~/.tmux/plugins/tpm/tpm
    if [[ ! -d "$HOME/.tmux/plugins/tpm" ]]; then
        git clone --depth 1 https://github.com/tmux-plugins/tpm "$HOME/.tmux/plugins/tpm"
        print_success "Installed tpm (press prefix + I inside tmux to install plugins)"
    fi
}

set_default_shell() {
    local zsh_path
    # Prefer the path listed in /etc/shells (Arch also resolves zsh via /usr/sbin)
    zsh_path="$(grep -m1 -E '^/usr/bin/zsh$|^/bin/zsh$' /etc/shells 2>/dev/null || command -v zsh || true)"
    [[ -n "$zsh_path" ]] || return 0
    [[ "$(getent passwd "$USER" 2>/dev/null | cut -d: -f7)" == "$zsh_path" ]] && return 0
    is_macos && return 0 # macOS defaults to zsh

    if confirm "Make zsh your default shell?"; then
        sudo chsh -s "$zsh_path" "$USER"
        print_success "Default shell set to $zsh_path (takes effect on next login)"
    fi
}

# Setup secret files that shouldn't be in version control
setup_secret_files() {
    print_header "Setting up secret files..."
    local secret_files=(
        "$HOME/.user-secrets"
        "$HOME/.gitconfig-secrets"
    )

    for file in "${secret_files[@]}"; do
        if [[ ! -f "$file" ]]; then
            touch "$file"
            # Set restrictive permissions for security
            chmod 600 "$file"
            print_success "Created $file with secure permissions"

            # Add helpful comments to the files
            case "$file" in
            */.user-secrets)
                echo "# Add your sensitive environment variables here" >"$file"
                echo "# Example:" >>"$file"
                echo "# export API_KEY='your-secret-key'" >>"$file"
                ;;
            */.gitconfig-secrets)
                echo "# Add your sensitive git configurations here" >"$file"
                echo "# Example:" >>"$file"
                echo "# [user]" >>"$file"
                echo "#     email = work@company.com" >>"$file"
                echo "#     signingkey = GPGKEY" >>"$file"
                ;;
            esac
        else
            print_warning "$file already exists, skipping..."
        fi
    done
}

# Move files that would block stow (e.g. a distro-provided ~/.zshrc) into a backup dir
backup_conflicts() {
    local conflicts
    conflicts="$(stow -n -v -R -d . -t "$HOME" . 2>&1 |
        sed -nE \
            -e 's/.*over existing target (.+) since.*/\1/p' \
            -e 's/.*existing target is neither a link nor a directory: (.+)$/\1/p' \
            -e 's/.*existing target is not owned by stow: (.+)$/\1/p' |
        sort -u || true)"
    [[ -n "$conflicts" ]] || return 0

    local backup_dir
    backup_dir="$HOME/.dotfiles-backup/$(date +%Y%m%d-%H%M%S)"
    print_header "Backing up files that would conflict to $backup_dir"
    while IFS= read -r rel; do
        [[ -e "$HOME/$rel" || -L "$HOME/$rel" ]] || continue
        mkdir -p "$backup_dir/$(dirname "$rel")"
        mv "$HOME/$rel" "$backup_dir/$rel"
        print_warning "Moved ~/$rel"
    done <<<"$conflicts"
}

# Create symlinks using stow
setup_symlinks() {
    print_header "Setting up dotfiles symlinks..."

    backup_conflicts

    # Use stow to create symlinks
    if stow -v -R -d . -t "$HOME" .; then
        print_success "Dotfiles linked successfully!"
    else
        print_error "Error linking dotfiles!"
        exit 1
    fi

    # Register custom bat syntaxes (e.g. Symfony Log) from ~/.config/bat/syntaxes
    if command_exists bat; then
        bat cache --build >/dev/null && print_success "bat syntax cache rebuilt"
    fi
}

# Import the shared rules in claude/CLAUDE.md from ~/.claude/CLAUDE.md. That file
# stays a real local file (not a symlink) so machine-specific rules and anything
# other installers write into it never land in this repo.
link_claude_md() {
    local shared="$DOTFILES_DIR/claude/CLAUDE.md"
    local target="$HOME/.claude/CLAUDE.md"
    [[ -f "$shared" ]] || return 0

    local ref="$shared"
    [[ "$shared" == "$HOME/"* ]] && ref="~/${shared#"$HOME/"}"
    local line="@$ref"

    if [[ -f "$target" ]] && grep -qxF "$line" "$target"; then
        return 0
    fi
    print_header "Claude Code global rules"
    mkdir -p "$HOME/.claude"
    if [[ -s "$target" ]]; then
        local tmp
        tmp="$(mktemp)"
        { echo "$line"; echo; cat "$target"; } >"$tmp"
        cp "$target" "$target.bak-$(date +%Y%m%d-%H%M%S)"
        mv "$tmp" "$target"
    else
        echo "$line" >"$target"
    fi
    print_success "~/.claude/CLAUDE.md imports $ref"
}

# Claude Code plugins from the local marketplace in .claude-plugins: installs the
# missing ones and updates the ones installed from here before.
install_claude_plugins() {
    local marketplace="$DOTFILES_DIR/.claude-plugins"
    [[ -f "$marketplace/.claude-plugin/marketplace.json" ]] || return 0
    command_exists claude || {
        print_warning "Claude Code not installed, skipping its plugins. Run install.sh again once it is."
        return 0
    }

    local plugins=() dir
    for dir in "$marketplace"/plugins/*/; do plugins+=("$(basename "$dir")"); done

    print_header "Claude Code plugins"
    confirm "Install or update the Claude Code plugins (${plugins[*]})?" || return 0

    local installed name
    installed="$(claude plugin list --json 2>/dev/null || true)"
    if [[ "$installed" == *'@dotfiles"'* ]]; then
        claude plugin marketplace update dotfiles || print_warning "Could not refresh the dotfiles marketplace"
    fi
    for name in "${plugins[@]}"; do
        if [[ "$installed" == *"\"id\": \"$name@dotfiles\""* ]]; then
            claude plugin update "$name@dotfiles" || print_warning "Updating $name failed"
        elif [[ "$installed" == *"\"id\": \"$name@"* ]]; then
            # The same plugin from two marketplaces would run twice
            print_warning "$name is already installed from another marketplace, skipping."
        else
            claude plugin install "$name" --marketplace "$marketplace" || print_warning "Installing $name failed"
        fi
    done
    echo "Restart Claude Code to load them. The changed-files sidebar needs the fullscreen layout: run /tui fullscreen once."
}

# Main installation process
main() {
    if [[ "$EUID" -eq 0 ]]; then
        print_error "Run this as your normal user, not root (sudo is used where needed)."
        exit 1
    fi

    clear || true
    echo -e "${BOLD}Dotfiles Installation Script${NC}"
    echo "This script will set up your dotfiles and install necessary dependencies."
    echo "Run this script at your own risk. It is highly opinionated and will replace a lot of your existing configuration."
    if [[ "$ASSUME_YES" == 0 ]]; then
        echo -e "Press ${BOLD}Enter${NC} to continue or ${BOLD}Ctrl+C${NC} to abort..."
        read -r
    fi

    # Check system and install dependencies
    if is_macos; then
        install_homebrew
        check_brew_packages
    elif is_arch; then
        install_pacman_packages
        install_aur_packages
        install_uv_tools
    fi

    install_stow
    install_zsh_plugins
    setup_secret_files
    setup_symlinks
    set_default_shell
    link_claude_md
    install_claude_plugins

    print_header "Installation Complete!"
    echo "Your dotfiles have been set up successfully."
    echo "You may need to restart your terminal for all changes to take effect."
}

# Run the script
main
