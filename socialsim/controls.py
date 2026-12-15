"""Simulation-time control conditions; no changes to a source initialization pool."""
import random
from pathlib import Path

from .core import SocialGraph, write_json, write_jsonl


def rewire_edges(users, edges, seed):
    rng = random.Random(seed)
    edges = set(map(tuple,edges))
    array = sorted(edges)
    swaps = 0
    for _ in range(max(1,len(edges))*20):
        if len(array)<2 or swaps>=5*len(edges):
            break
        i,j = rng.sample(range(len(array)),2)
        (a,b),(c,d) = array[i],array[j]
        if len({a,b,c,d})<4 or (a,d) in edges or (c,b) in edges:
            continue
        edges.remove((a,b)); edges.remove((c,d))
        edges.update([(a,d),(c,b)])
        array[i],array[j] = (a,d),(c,b)
        swaps += 1
    return sorted(edges), swaps


def prepare_network(root, config):
    if config.get('network_initialization','original') != 'randomized':
        return
    from .core import read_json
    root = Path(root)/'initialization'
    state = read_json(root/'state.json')
    original = set(map(tuple,state['edges']))
    edges, swaps = rewire_edges(state['users'],state['edges'],config.get('network_seed',config['seed']))
    graph = SocialGraph(state['users'],edges)
    state.update(edges=graph.dump(),friends=graph.friend_pairs(),network_rewiring=dict(swaps=swaps,seed=config.get('network_seed',config['seed']),degree_preserving=True,changed_edges=len(original ^ set(edges))))
    write_json(root/'state.json',state)
    write_jsonl(root/'initial_relations.jsonl',[dict(**{'from':a,'to':b},relation=graph.relation(a,b)) for a,b in graph.dump()])
    write_jsonl(root/'initial_friends.jsonl',[dict(user_a=a,user_b=b,relation='朋友') for a,b in graph.friend_pairs()])
