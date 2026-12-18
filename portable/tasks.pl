#!/usr/bin/perl
use strict;
use warnings;
use JSON::PP;
use Time::HiRes qw(time sleep);
use IO::Select;
use Fcntl 'F_SETFD';
use File::Basename 'dirname';
use File::Temp 'tempfile';
use POSIX ':sys_wait_h';

my %labels = (
    download=>'Download', finder=>'File transfer', brew=>'Homebrew', docker=>'Docker',
    ollama=>'Ollama', git=>'Git', pip=>'Python packages', npm=>'npm', zip=>'Archive',
    video=>'Video conversion', convert=>'File conversion', heic=>'HEIC conversion', compile=>'Compilation',
);
my $root = $ENV{TBL_HOME_DIR} || '';
die "Launch this tool through the TouchBar Living task wrapper\n" unless $root =~ m{^/};
my $folder = "$root/State/Tasks";
my @notices = qw(plug unplug full low bt btoff drive eject network offline online shot download unlock display);

sub millis { int(time() * 1000) }

sub identifier {
    open my $source, '-|', '/usr/bin/uuidgen' or die "Could not assign a task ID\n";
    my $id = lc(<$source> || '');
    close $source;
    $id =~ s/[^a-f0-9]//g;
    die "Invalid task ID\n" unless length($id)==32;
    return $id;
}

sub write_record {
    my ($path, $data) = @_;
    my ($temp, $draft) = tempfile('.record-XXXXXX', DIR => dirname($path), UNLINK => 0);
    my $written = eval {
        chmod 0600, $draft or die $!;
        print {$temp} JSON::PP->new->utf8->encode($data) or die $!;
        close($temp) or die $!;
        rename($draft, $path) or die $!;
        1;
    };
    unlink $draft;
    return $written;
}

sub observe {
    my ($kind, $text) = @_;
    $text =~ s/\e\[[0-?]*[ -\/]*[\@-~]//g;
    if ($kind eq 'git' && $text =~ /((?:Receiving|Counting|Compressing|Writing) objects|Resolving deltas):\s*(\d{1,3})%/) {
        my ($phase,$n)=($1,$2); $phase =~ s/ objects//;
        return ($n > 100 ? 100 : $n, $phase);
    }
    if ($kind eq 'ollama' && $text =~ /pulling\s+[a-f0-9]{6,}\s*:\s*(\d{1,3})%/) {
        return ($1 > 100 ? 100 : $1, 'Current layer');
    }
    if ($kind eq 'docker' && $text =~ /(Downloading|Extracting).*?([\d.]+)\s*(kB|KB|MB|GB|B)\s*\/\s*([\d.]+)\s*(kB|KB|MB|GB|B)/) {
        my ($phase,$done,$a,$total,$b)=($1,$2,$3,$4,$5);
        my %size=(B=>1,KB=>1e3,MB=>1e6,GB=>1e9);
        if ($total > 0) {
            my $percent = 100*$done*$size{uc($a)}/($total*$size{uc($b)});
            return ($percent > 100 ? 100 : $percent,"$phase layer");
        }
    }
    if ($kind eq 'download' && $text =~ /^\s*(\d{1,3})(?:\.\d+)?%\s*$/ && $1<=100) {
        return ($1,'');
    }
    return ();
}

my $mode = shift(@ARGV) || '';
my $kind = shift(@ARGV) || '';
if ($mode eq 'preview') {
    my $item = shift(@ARGV) || '';
    die "Use preview egg or preview notice\n" unless $kind eq 'egg' || $kind eq 'notice';
    open my $file, '<:raw', $ENV{TBL_RESOURCE_DIR} . '/living-catalog.json' or die $!;
    local $/;
    my $catalog = decode_json(<$file>);
    my @keys = $kind eq 'notice' ? @notices : (map({$_->[0]} @{$catalog->{rare}}), @{$catalog->{seasonal}});
    if ($item eq 'list') {print join("\n", @keys)."\n"; exit 0}
    die "Unknown preview. Use list to see the available IDs.\n" unless grep {$_ eq $item} @keys;
    write_record("$root/State/preview.json", {id=>identifier(),kind=>$kind,item=>$item,at=>millis()}) or die "Could not prepare preview\n";
    exit 0;
}
if (($mode ne 'run' && $mode ne 'sample') || !$labels{$kind}) {
    die "Usage: tasks run KIND -- COMMAND [ARG ...], tasks sample KIND, or tasks preview egg|notice ID\n";
}
shift(@ARGV) if @ARGV && $ARGV[0] eq '--';
die "Supply a command after --\n" if $mode eq 'run' && !@ARGV;
opendir my $items, $folder or die "The dashboard must complete first-run setup first\n";
for my $entry (readdir $items) {
    next unless $entry =~ /\A[a-f0-9]{32}\.json\z/;
    my $file = "$folder/$entry";
    unlink $file if -f $file && (stat($file))[9] < time()-300;
}
closedir $items;

my $id = identifier();
my %job = (id=>$id, kind=>$kind, title=>$labels{$kind}, status=>'active', started=>millis());
my $path = "$folder/$id.json";
my $previous = 0;
sub publish {
    my ($force) = @_;
    my $now = millis();
    return if !$force && $now-$previous < 2200;
    $job{at} = $now;
    warn "TouchBar Living progress could not be written\n" if !write_record($path,\%job) && !$previous;
    $previous = $now;
}
publish(1);
my $exit = 0;
my $interrupted = 0;
local $SIG{INT} = sub {$interrupted=1};
if ($mode eq 'sample') {
    for my $item (0..12) {
        last if $interrupted;
        @job{'percent','detail'} = (int($item*100/12),'Test progress');
        publish(1);
        sleep(.55);
    }
} else {
    pipe(my $reader,my $writer) or die "Error opening the command output stream\n";
    my $child = fork();
    die "Error launching the selected command\n" unless defined $child;
    if (!$child) {
        $SIG{INT} = 'DEFAULT';
        close $reader;
        open STDERR, '>&', $writer or exit 126;
        close $writer;
        exec {$ARGV[0]} @ARGV or exit 127;
    }
    close $writer;
    my $selector = IO::Select->new($reader);
    my $tail = '';
    while ($selector->count) {
        publish(0);
        for my $stream ($selector->can_read(.5)) {
            my $count = sysread($stream, my $data, 16384);
            next unless defined $count;
            if ($count==0) { $selector->remove($stream); close $stream; next }
            print STDERR $data;
            my @lines = split(/[\r\n]+/, $tail.$data, -1);
            $tail = pop(@lines) || '';
            $tail = substr($tail,-4096) if length($tail)>4096;
            for my $line (@lines) {
                my @sample = observe($kind, $line);
                @job{'percent','detail'}=@sample if @sample;
            }
        }
    }
    my $waited;
    do {
        $waited = waitpid($child,WNOHANG);
        if (!$waited) { publish(0); sleep(.4) }
    } while !$waited;
    my $status = $?;
    $exit = $status & 127 ? 128+($status & 127) : $status >> 8;
}
$exit = 130 if $interrupted && !$exit;
delete @job{'percent','detail'};
$job{status} = $exit==0 ? 'success' : $exit==130 || $exit==143 ? 'cancel' : 'failure';
$job{exit} = $exit;
publish(1);
exit $exit;
