package com.du.map2.service;

import com.du.map2.repository.StoreRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Collectors;

@Service
public class StoreService {

    private final StoreRepository storeRepository;

    public StoreService(StoreRepository storeRepository) {
        this.storeRepository = storeRepository;
    }

    public List<double[]> getPoints() {
        return storeRepository.findAll()
                .stream()
                .map(e -> new double[]{
                        e.getGeom().getX(), // lon
                        e.getGeom().getY()  // lat
                })
                .collect(Collectors.toList());
    }

    
}