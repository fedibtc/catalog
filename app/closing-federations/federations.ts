// TEMPORARY: the Fedi-hosted federations closing in December 2026, which
// Fedi's Discover list showed before October. Remove this page in January
// 2027, once the migrations finish.
//
// `endsAt` is each federation's own end time (`fedi:popup_end_timestamp` in
// its metadata), in Unix seconds.

export interface ClosingFederation {
    name: string
    endsAt: number
    invite: string
}

export const closingFederations: ClosingFederation[] = [
    {
        name: "Global Bitcoin Federation",
        endsAt: 1797379199,
        invite: "fed11qgqyj3mfwfhksw309uergwf3vvuxyefcvgcrwcmyxaskvvnzxs6nzdrxv3jnxwrz8pjrgdesv5crwve5xv6xyvtyv56nqcfevsmrwv3kx5erwv3n8qcrvde5qyqjqx7tvnngau9nmcadjm9e3dp69lvh920l5rak7r3x4thxn5w5vwuhsc2yh9",
    },
    {
        name: "Victoria BTC",
        endsAt: 1796083199,
        invite: "fed11qgqyj3mfwfhksw309umrwepev4nrjdmpxy6xvctxxe3kxcejvvmrjefsvd3rsdnyv5ergdfcvccnjdenvdnxyvrx8ymrqcekv3nrvwrzxajrwve3vv6k2vejqgqjq6etekt2hq7khgc7x6uzrjyldnr62lfpx0xl3pqp3qeaxacy2mlxrmf55g",
    },
    {
        name: "Orange Club Africa",
        endsAt: 1797379199,
        invite: "fed11qgqyj3mfwfhksw309ajkxc3jxejkgd3jxcerqdf5xs6r2c3svgunxvf4xuckxenrvyunxcn9vsmxvdr9xvensv3kvvmrgveexymkzvp5vcmnjer9xcunxdmpqyqjquvwggd7za6gvcunxrge36rsku69a0g8k2rxkh7n097h8e9ufjd05j3thz",
    },
    {
        name: "LatNet",
        endsAt: 1797379199,
        invite: "fed11qgqyj3mfwfhksw309a3nydehv9nrvve3vgexvefevscnjc35v5unwvtxxpnxgdmpv93x2cnxvsurxv34xpsnvdtpvdnxxdtzx4jr2wrpx3jxzv3evg6rqdphqqqjqlq7msxx4jdmfevpuph44r9xrjw2ze5m59hmuez0n33acrly0wggfl2k80",
    },
    {
        name: "Marigold Trust Network",
        endsAt: 1796428799,
        invite: "fed11qgqyj3mfwfhksw309anrjdfjvcunsvtrvgunzdpnxvenzdp3xsuxvceev5cn2v35xanrgefsxcurgv3ev3nr2en9vgunqe3h8q6nqeph8q6xge338pskyephqvqjqlwcdz5xnyxdyue348sm8p4nfjua52fh57ugt44adg9x5ww283amm3sfuj",
    },
    {
        name: "Bitcoin Principles",
        endsAt: 1797379199,
        invite: "fed11qgqzygrhwden5te0v9cxjtnzd96xxmmfdec8y6twvd5hqmr9wvhxuet59upqzg9jzp5vsn6mzt9ylhun70jy85aa0sn7sepdp4fw5tjdeehah0hfmufvlqem",
    },
    {
        name: "Bitcoinomad",
        endsAt: 1796428799,
        invite: "fed11qgqyj3mfwfhksw309askxcehvdjnjwtpx4jrvvt9xp3nwerpv9snwve3xucx2drxxg6nqcn9x5cr2wf5vsmnxcfsxe3njv3nxe3njdp3x43nxcmxv5cnxwp5qgqjpkpr4eazrw63wfcc0utc7xxpkz7aduc4r9wvcem0dsjxt4chuf5787sarq",
    },
    {
        name: "BTC Brasil",
        endsAt: 1796083199,
        invite: "fed11qgqyj3mfwfhksw309uenvdehv9nrgvtpxy6xxwp3v5ukyefcxuerze3sxq6kxdmxv93xvwp58yungwp4x5erxwtpxs6x2e3exa3nwwpexdsnvenrv5cxxd3cqqqjpcznetu42epmmkvnvar0w3yy8n0a0sktvrj54twzdlaykzf634f6m6lfnw",
    },
]
