"""ANM channel bindings for the detailed skeleton of each FE0 MDL.
Indices follow the hierarchy and constant local translations of the idle clip.
The second skeleton in a player MDL is a separate shadow proxy.
"""
# root, waist, chest, right/left hips, neck, head, right/left clavicles, pecs
RIG = {
    'MAN': (0,1,2,39,43,19,20,6,23,4,36),
    'ZOFFY': (21,22,23,59,63,41,42,27,45,25,56),
    'ACE': (0,1,2,48,44,3,4,13,27,11,10),
    'SEV': (0,1,2,46,42,18,19,5,26,3,39),
    'JACK': (0,1,2,41,45,35,36,20,3,17,19),
    'TARO': (0,9,10,1,5,13,14,18,33,46,12),
    'LEO': (21,22,23,68,72,25,26,30,48,45,47),
    'FATHER': (0,1,2,38,42,19,20,6,23,4,35),
    'MEBIUS': (0,9,10,1,5,11,12,30,17,45,16),
    'BALTAN': (20,25,26,47,21,35,None,39,27),
    'ZETTON': (21,22,23,50,46,24,25,39,32),
    'ELEKING': (28,38,39,63,59,40,41,53,48),
    'NACKLE': (21,22,23,59,65,57,58,25,40,24,55),
    'BK': (26,27,28,59,63,29,30,45,36),
    'VAKISHIM': (22,23,24,44,48,25,26,32,38),
    'HIPPORIT': (21,22,23,45,41,24,25,35,29),
    'TEMPEROR': (21,30,31,26,22,32,33,36,45),
    'BABARUE': (21,22,23,58,62,25,26,45,32,31,30),
}
RIG['ZETTON_B'] = RIG['ZETTON']
EXTRA = {
    'LEO': {18:35,22:53,77:60,78:61}, 'BABARUE': {17:49,18:50},
    'BALTAN': {23:44,24:32},
    'ELEKING': dict(zip([25,26,27,28,29,66,67,68,69],range(29,38)),
                    **{}) | {30:42,79:67,80:46,81:47,82:58,83:44,84:43},
    'BK': {25:54,26:55,27:56,28:57,29:58,30:31,31:32},
    'VAKISHIM': {30:27,31:29},
    'HIPPORIT': dict(zip([25,26,27,28,29,66,67],range(49,56))),
    'TEMPEROR': {23:41,24:51,77:54,78:55,79:56,80:57},
}

def bindings(key, bones):
    root, waist, chest, rh, lh, neck, head, right, left, *pecs = RIG[key]
    result = {0:root,1:waist,10:chest,13:neck}
    if head is not None: result[14] = head
    for channels, start in [([2,7,8,9],rh),([3,4,5,6],lh),
                            ([11,15,16,17,18],right),([12,19,20,21,22],left)]:
        result.update(zip(channels,range(start,start+len(channels))))
    result.update(enumerate(pecs,74))
    result.update(EXTRA.get(key,{}))
    assert len(set(result.values())) == len(result)
    for i in result.values():
        while bones[i]['parent'] >= 0: i = bones[i]['parent']
        assert i == root, (key,i,root)
    return result

# Mutually exclusive hand shapes, one closed hand per wrist for preview.
HAND_SETS = {'MAN':(11,28),'ZOFFY':(32,50),'ACE':(18,32),'SEV':(10,31),
             'JACK':(8,25),'TARO':(23,38),'LEO':(36,54),'FATHER':(11,28),
             'MEBIUS':(22,35),'NACKLE':(30,45),'BABARUE':(37,51)}

def hidden_parts(key):
    skip = {i for start in HAND_SETS.get(key,()) for i in range(start+1,start+6)}
    if key in ('ZETTON','ZETTON_B'): skip.update([38,45])
    return skip
