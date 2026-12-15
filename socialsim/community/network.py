import random
from collections import Counter

import igraph as ig
import leidenalg


def build_graph(data, step, config, interactions):
    weights = Counter()
    if config['network_type'] != 'interaction':
        for a, b in data.state(step)['edges']:
            if a != b:
                weights[a, b] += config['alpha']
    if config['network_type'] != 'relation':
        for row in interactions:
            if max(0, step-config['interaction_window']) < row['step'] <= step:
                weights[row['sender'], row['receiver']] += config['beta'] * row['weight']
    undirected = Counter()
    for (a, b), w in weights.items():
        if a in data.users and b in data.users and a != b and w > 0:
            undirected[tuple(sorted((a, b)))] += w
    positions = {uid: i for i, uid in enumerate(data.users)}
    graph = ig.Graph(n=len(data.users), edges=[(positions[a], positions[b]) for a, b in sorted(undirected)], directed=False)
    graph.vs['name'] = data.users
    graph.es['weight'] = [undirected[pair] for pair in sorted(undirected)]
    return graph


def detect(graph, config):
    if not graph.ecount():
        return {}, [], None, 'no_edges'
    if config['algorithm'] == 'leiden':
        partition = leidenalg.find_partition(graph, leidenalg.RBConfigurationVertexPartition,
            weights='weight', resolution_parameter=config['resolution'], seed=config['seed'])
    else:
        ig.set_random_number_generator(random.Random(config['seed']))
        partition = graph.community_multilevel(weights='weight', resolution=config['resolution'])
    groups = {}
    for raw, indices in enumerate(partition):
        members = {graph.vs[i]['name'] for i in indices if graph.degree(i) > 0}
        if len(members) >= config['min_community_size']:
            groups[raw] = members
    modularity = graph.modularity(partition.membership, weights='weight')
    reason = 'insufficient_communities' if len(groups) < 2 else ('nonpositive_modularity' if modularity <= 0 else 'not_a_stability_test')
    return groups, partition.membership, modularity, reason


def align(previous, current, threshold, next_id):
    candidates = []
    overlaps = []
    for old, a in previous.items():
        for raw, b in current.items():
            shared = len(a & b)
            if shared:
                score = shared / len(a | b)
                overlaps.append(dict(previous_id=old, raw_community_id=raw, shared_members=shared, jaccard=score))
                if score >= threshold:
                    candidates.append((-score, old, raw))
    mapping, used = {}, set()
    for negative, old, raw in sorted(candidates):
        if raw not in mapping and old not in used:
            mapping[raw] = old
            used.add(old)
    for raw in sorted(current):
        if raw not in mapping:
            mapping[raw] = f'c{next_id:04d}'
            next_id += 1
    records = []
    for row in overlaps:
        old, raw = row['previous_id'], row['raw_community_id']
        records.append(dict(row, community_id=mapping[raw], matched=mapping[raw] == old,
                            split=sum(r['previous_id'] == old for r in overlaps) > 1,
                            merge=sum(r['raw_community_id'] == raw for r in overlaps) > 1))
    for raw in sorted(current):
        if mapping[raw] not in previous:
            records.append(dict(event='new', raw_community_id=raw, community_id=mapping[raw]))
    for old in sorted(previous):
        if old not in mapping.values():
            records.append(dict(event='disappeared', previous_id=old))
    return mapping, records, next_id


def memberships(data, config, interactions):
    ref, mode = config['community_reference_step'], config['community_mode']
    times = [ref] if mode == 'fixed' else sorted(set(range(ref, data.last_step+1, config['community_interval'])) | {data.last_step})
    previous, next_id, rows, structures, alignment, changes = {}, 0, [], [], [], []
    previous_membership = {}
    graphs = {}
    for step in times:
        graph = build_graph(data, step, config, interactions)
        groups, raw_membership, modularity, reason = detect(graph, config)
        mapping, records, next_id = align(previous, groups, config['jaccard_threshold'], next_id)
        stable = {mapping[raw]: members for raw, members in groups.items()}
        graphs[step] = graph
        assignment = {uid: (mapping[raw], raw) for raw, members in groups.items() for uid in members}
        for uid in data.users:
            cid, raw = assignment.get(uid, ('unassigned', -1))
            rows.append(dict(step=step, user_id=uid, community_id=cid, raw_community_id=raw,
                             community_size=len(stable.get(cid, set())), community_mode=mode, network_type=config['network_type']))
            if uid in previous_membership and previous_membership[uid] != cid:
                changes.append(dict(step=step, user_id=uid, previous_community=previous_membership[uid], community_id=cid))
            previous_membership[uid] = cid
        assigned = sum(map(len, stable.values()))
        cross = sum(assignment.get(graph.vs[e.source]['name'], ('unassigned',))[0] != assignment.get(graph.vs[e.target]['name'], ('unassigned',))[0] for e in graph.es)
        for cid in sorted(stable) or ['unassigned']:
            members = stable.get(cid, set())
            sub = graph.induced_subgraph([v.index for v in graph.vs if v['name'] in members])
            structures.append(dict(step=step, community_id=cid, size=len(members), n_communities=len(stable),
                modularity=modularity, internal_density=sub.density() if len(members)>1 else None,
                cross_edge_ratio=cross/graph.ecount() if graph.ecount() else None,
                isolated_nodes=sum(d == 0 for d in graph.degree()), unassigned_ratio=1-assigned/len(data.users),
                status=reason, n_edges=graph.ecount(),
                matched_jaccard=next((r['jaccard'] for r in records if r.get('matched') and r.get('community_id')==cid),None),
                migration_count=sum(r['step']==step for r in changes)))
        alignment.extend(dict(r, step=step) for r in records)
        previous = stable
    return rows, structures, alignment, changes, graphs
